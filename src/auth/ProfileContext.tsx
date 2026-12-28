import { clearSignupDrafts } from '../lib/signupDraft';
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from 'react';
import { authErrorMessage, neon, neonConfigured, readLiveSession } from '../lib/neon';
import { useRefreshWhileVisible } from '../lib/useRefreshOnVisible';
import { formatPhone, isValidPhone, PHONE_HINT } from '../lib/phone';
import { clearPickupChoice } from '../lib/pickup';
import { saveTipChoice } from '../cart/CartContext';

export type ProfileType = 'bonafide' | 'patio' | 'consumidor';
export type ProfileStatus = 'pending' | 'active' | 'rejected';

type ProfileBase = {
  userId: string;
  status: ProfileStatus;
  isAdmin: boolean;
  name: string;
  email: string;
  createdAt: string;
};

export type BonafideProfile = ProfileBase & {
  type: 'bonafide';
  phone: string;
  farmName: string;
  town: string;
  cuerdas: number;
  bonafideId: string;
  farmSlug: string | null;
};

export type PatioProfile = ProfileBase & {
  type: 'patio';
  phone: string;
  town: string;
  produces: string;
  monthlyEstimate: string;
  vouchedByName: string;
  vouchedByBonafide: string;
  farmSlug: string | null;
};

export type ConsumidorProfile = ProfileBase & {
  type: 'consumidor';
  phone: string;
  town: string;
  householdSize: number;
  pickupId: string;
  cajitaInterested: boolean;
};

export type Profile = BonafideProfile | PatioProfile | ConsumidorProfile;

type ProfileDraft =
  | Omit<BonafideProfile, 'userId' | 'status' | 'isAdmin' | 'createdAt' | 'farmSlug'>
  | Omit<PatioProfile, 'userId' | 'status' | 'isAdmin' | 'createdAt' | 'farmSlug'>
  | Omit<ConsumidorProfile, 'userId' | 'status' | 'isAdmin' | 'createdAt'>;

type ProfileState = {
  profile: Profile | null;
  userId: string | null;
  email: string;
  loading: boolean;
  sessionError: string | null;
  signUp: (email: string, password: string, name: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<Profile | null>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  saveProfile: (draft: ProfileDraft) => Promise<Profile>;
  refresh: () => Promise<Profile | null>;
  ensureSession: () => Promise<boolean>;
  clear: () => Promise<void>;
};

const ProfileCtx = createContext<ProfileState | null>(null);

type ProfileRow = {
  user_id: string;
  role: ProfileType;
  status: ProfileStatus;
  is_admin: boolean;
  name: string;
  email: string;
  phone: string | null;
  town: string | null;
  farm_name: string | null;
  cuerdas: number | string | null;
  bonafide_id: string | null;
  produces: string | null;
  monthly_estimate: string | null;
  vouched_by_name: string | null;
  vouched_by_bonafide: string | null;
  household_size: number | null;
  pickup_id: string | null;
  cajita_interested: boolean;
  farm_slug: string | null;
  created_at: string;
};

function passwordChangeMessage(error: unknown): string {
  const message = authErrorMessage(error);
  if (/contraseña no coinciden|invalid email or password|invalid password|incorrect password/i.test(message)) {
    return 'La contraseña actual no coincide.';
  }
  return message;
}

function sessionCheckMessage(error: unknown): string {
  const message = authErrorMessage(error);
  if (message.startsWith('No hay conexión') || message === 'Falta configurar la base de datos.') return message;
  return 'No pudimos comprobar tu sesión. Revisa la red e inténtalo de nuevo.';
}

function mapProfile(row: ProfileRow): Profile {
  const base = {
    userId: row.user_id,
    status: row.status,
    isAdmin: row.is_admin,
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
  };
  if (row.role === 'bonafide') {
    return {
      ...base,
      type: 'bonafide',
      phone: row.phone ?? '',
      farmName: row.farm_name ?? '',
      town: row.town ?? '',
      cuerdas: Number(row.cuerdas ?? 0),
      bonafideId: row.bonafide_id ?? '',
      farmSlug: row.farm_slug,
    };
  }
  if (row.role === 'patio') {
    return {
      ...base,
      type: 'patio',
      phone: row.phone ?? '',
      town: row.town ?? '',
      produces: row.produces ?? '',
      monthlyEstimate: row.monthly_estimate ?? '',
      vouchedByName: row.vouched_by_name ?? '',
      vouchedByBonafide: row.vouched_by_bonafide ?? '',
      farmSlug: row.farm_slug,
    };
  }
  return {
    ...base,
    type: 'consumidor',
    phone: row.phone ?? '',
    town: row.town ?? '',
    householdSize: row.household_size ?? 1,
    pickupId: row.pickup_id ?? '',
    cajitaInterested: row.cajita_interested,
  };
}

function draftToRow(draft: ProfileDraft, userId: string, email: string) {
  const common = {
    user_id: userId,
    role: draft.type,
    name: draft.name,
    email,
    town: draft.town,
  };
  if (draft.type === 'bonafide') {
    return {
      ...common,
      phone: draft.phone,
      farm_name: draft.farmName,
      cuerdas: draft.cuerdas,
      bonafide_id: draft.bonafideId,
    };
  }
  if (draft.type === 'patio') {
    return {
      ...common,
      phone: draft.phone,
      produces: draft.produces,
      monthly_estimate: draft.monthlyEstimate,
      vouched_by_name: draft.vouchedByName,
      vouched_by_bonafide: draft.vouchedByBonafide,
    };
  }
  return {
    ...common,
    phone: draft.phone,
    household_size: draft.householdSize,
    pickup_id: draft.pickupId,
    cajita_interested: draft.cajitaInterested,
  };
}

const SESSION_KEY = 'dlm:session:v1';

function announceSignedOut() {
  try {
    window.localStorage.setItem(SESSION_KEY, `out:${Date.now()}`);
  } catch {
    // storage may be unavailable; the other tab keeps its own session until reload
  }
}

function announceSignedIn() {
  try {
    window.localStorage.setItem(SESSION_KEY, `in:${Date.now()}`);
  } catch {
    // storage may be unavailable; the other tab picks up the session on the next reload
  }
}

const SESSION_ENDED_KEY = 'dlm:session-ended';

export function sessionEndedNotice(): boolean {
  try {
    return window.sessionStorage.getItem(SESSION_ENDED_KEY) === '1';
  } catch {
    return false;
  }
}

export function clearSessionEndedNotice() {
  try {
    window.sessionStorage.removeItem(SESSION_ENDED_KEY);
  } catch {
    // sessionStorage may be unavailable
  }
}

function forgetCart() {
  try {
    window.localStorage.removeItem('dlm:cart:v1');
  } catch {
    // storage may be unavailable
  }
  try {
    window.sessionStorage.setItem(SESSION_ENDED_KEY, '1');
  } catch {
    // sessionStorage may be unavailable
  }
  window.dispatchEvent(new Event('dlm:session-ended'));
}

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const userIdRef = useRef<string | null>(null);
  const sessionErrorRef = useRef<string | null>(null);
  sessionErrorRef.current = sessionError;

  const profileRef = useRef<Profile | null>(null);
  profileRef.current = profile;
  // Bumped on save and sign-out so a read that started earlier cannot undo them.
  const profileVersion = useRef(0);
  const signOutCount = useRef(0);

  const loadProfile = useCallback(async (id: string | null) => {
    if (!id || !neonConfigured) {
      setProfile(null);
      return null;
    }
    const version = profileVersion.current;
    const { data, error } = await neon.from('profiles').select('*').eq('user_id', id).maybeSingle();
    if (version !== profileVersion.current) return profileRef.current;
    if (error) throw new Error(authErrorMessage(error));
    const next = data ? mapProfile(data as ProfileRow) : null;
    profileRef.current = next;
    setProfile(next);
    return next;
  }, []);

  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    if (!neonConfigured) {
      setUserId(null);
      setProfile(null);
      setSessionError(null);
      if (!quiet) setLoading(false);
      return null;
    }
    const signOuts = signOutCount.current;
    try {
      let live = await readLiveSession();
      if (!live && userIdRef.current) {
        await new Promise(resolve => setTimeout(resolve, 250));
        live = await readLiveSession();
      }
      if (signOuts !== signOutCount.current) return null;
      const sessionEmail = live?.email ?? '';
      const id = live?.id ?? null;
      // Another device changed the password and this session was closed.
      if (!id && userIdRef.current) {
        userIdRef.current = null;
        profileVersion.current += 1;
        profileRef.current = null;
        setProfile(null);
        setUserId(null);
        setEmail('');
        setSessionError(null);
        forgetCart();
        announceSignedOut();
        return null;
      }
      if (!id) {
        userIdRef.current = null;
        setProfile(null);
        setUserId(null);
        setEmail('');
        setSessionError(null);
        return null;
      }
      // Another account was opened in this browser. Start over so nothing from the previous one carries over.
      if (userIdRef.current && id !== userIdRef.current) {
        userIdRef.current = null;
        profileVersion.current += 1;
        clearPickupChoice();
        saveTipChoice(0);
        clearSignupDrafts();
        try {
          window.localStorage.removeItem('dlm:cart:v1');
        } catch {
          // storage may be unavailable
        }
        window.location.reload();
        return null;
      }
      // Keep the open account if the profile cannot be read. A failed check is not a sign-out.
      const next = await loadProfile(id);
      if (signOuts !== signOutCount.current) return null;
      userIdRef.current = id;
      setUserId(id);
      setEmail(sessionEmail);
      setSessionError(null);
      return next;
    } catch (err) {
      if (signOuts !== signOutCount.current) return null;
      if (!userIdRef.current) setSessionError(sessionCheckMessage(err));
      throw err;
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [loadProfile]);

  const ensureSession = useCallback(async () => {
    const expected = userIdRef.current;
    if (!expected) return false;
    try {
      await refresh(true);
    } catch {
      // Keep the open account when the check itself fails.
    }
    return userIdRef.current === expected;
  }, [refresh]);

  useEffect(() => {
    void refresh().catch(() => setLoading(false));
  }, [refresh]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== SESSION_KEY || !event.newValue) return;
      if (event.newValue.startsWith('out:')) {
        // The other tab still holds the session in memory. Reload so it cannot keep reserving.
        clearPickupChoice();
        saveTipChoice(0);
        window.location.reload();
        return;
      }
      if (event.newValue.startsWith('in:')) {
        // The session cookie is already shared. Read it without blanking the page.
        void refresh(true).catch(() => undefined);
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [refresh]);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      if (userIdRef.current) {
        void refresh(true).catch(() => undefined);
        return;
      }
      if (sessionErrorRef.current) void refresh().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    window.addEventListener('online', check);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
      window.removeEventListener('online', check);
    };
  }, [refresh]);

  useRefreshWhileVisible(() => {
    if (userIdRef.current) void refresh(true).catch(() => undefined);
    else if (sessionErrorRef.current) void refresh().catch(() => undefined);
  }, Boolean(userId) || Boolean(sessionError));

  const createdEmail = useRef('');
  const signUp = useCallback(async (nextEmail: string, password: string, name: string) => {
    const key = nextEmail.toLowerCase();
    // The account may already exist from an attempt whose session check failed.
    if (createdEmail.current !== key) {
      const { error } = await neon.auth.signUp.email({ email: nextEmail, password, name });
      if (error) throw new Error(authErrorMessage(error));
      createdEmail.current = key;
      clearSessionEndedNotice();
    }
    // Keep the signup form on screen so a failure here does not lose what was typed.
    try {
      await refresh(true);
    } catch (err) {
      setSessionError(null);
      throw err;
    }
    if (!userIdRef.current) {
      const { error } = await neon.auth.signIn.email({ email: nextEmail, password });
      if (error) throw new Error(authErrorMessage(error));
      try {
        await refresh(true);
      } catch (err) {
        setSessionError(null);
        throw err;
      }
      if (!userIdRef.current) throw new Error('No pudimos abrir tu cuenta. Inténtalo de nuevo.');
    }
    createdEmail.current = '';
  }, [refresh]);

  const signIn = useCallback(async (nextEmail: string, password: string) => {
    const { error } = await neon.auth.signIn.email({ email: nextEmail, password });
    if (error) throw new Error(authErrorMessage(error));
    announceSignedIn();
    clearSessionEndedNotice();
    return refresh();
  }, [refresh]);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    try {
      const { error } = await neon.auth.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      if (error) throw new Error(passwordChangeMessage(error));
    } catch (err) {
      throw new Error(passwordChangeMessage(err));
    }
  }, []);

  const saveProfile = useCallback(async (draft: ProfileDraft) => {
    if (!(await ensureSession())) throw new Error('Tu sesión terminó. Entra otra vez.');
    const { data } = await neon.auth.getSession();
    const id = data?.user?.id;
    const sessionEmail = data?.user?.email;
    if (!id || !sessionEmail) throw new Error('Necesitas crear la cuenta primero.');
    if (id !== userIdRef.current) throw new Error('Tu sesión terminó. Entra otra vez.');
    if (!isValidPhone(draft.phone)) throw new Error(PHONE_HINT);
    const row = draftToRow({ ...draft, phone: formatPhone(draft.phone) }, id, sessionEmail);
    const { data: saved, error } = await neon.from('profiles').upsert(row).select('*').single();
    if (error) throw new Error(authErrorMessage(error));
    const mapped = mapProfile(saved as ProfileRow);
    profileVersion.current += 1;
    profileRef.current = mapped;
    setProfile(mapped);
    if ((mapped.type === 'bonafide' || mapped.type === 'patio') && mapped.farmSlug && mapped.status === 'active') {
      const farmPatch = mapped.type === 'bonafide'
        ? { name: mapped.farmName, farmer: mapped.name, region: mapped.town, cuerdas: mapped.cuerdas }
        : {
            name: `Patio de ${mapped.name}`,
            farmer: mapped.name,
            region: mapped.town,
            bio: mapped.produces,
            story: mapped.produces,
          };
      const { error: farmError } = await neon.from('farms').update(farmPatch).eq('slug', mapped.farmSlug);
      if (farmError) throw new Error(authErrorMessage(farmError));
    }
    clearSignupDrafts();
    setUserId(id);
    setEmail(sessionEmail);
    announceSignedIn();
    return mapped;
  }, [ensureSession]);

  const clear = useCallback(async () => {
    await neon.auth.signOut();
    signOutCount.current += 1;
    profileVersion.current += 1;
    profileRef.current = null;
    clearPickupChoice();
    saveTipChoice(0);
    clearSignupDrafts();
    createdEmail.current = '';
    userIdRef.current = null;
    setProfile(null);
    setUserId(null);
    setEmail('');
    setSessionError(null);
    announceSignedOut();
  }, []);

  const value = useMemo<ProfileState>(() => ({
    profile, userId, email, loading, sessionError, signUp, signIn, changePassword, saveProfile, refresh, ensureSession, clear,
  }), [profile, userId, email, loading, sessionError, signUp, signIn, changePassword, saveProfile, refresh, ensureSession, clear]);

  return <ProfileCtx.Provider value={value}>{children}</ProfileCtx.Provider>;
}

export function useProfile(): ProfileState {
  const ctx = useContext(ProfileCtx);
  if (!ctx) throw new Error('useProfile must be used within a ProfileProvider');
  return ctx;
}

export const profileLabels: Record<ProfileType, { label: string; short: string }> = {
  bonafide:   { label: 'Agricultor Bonafide', short: 'Bonafide' },
  patio:      { label: 'Cosecha de Patio',    short: 'Patio' },
  consumidor: { label: 'Consumidor',          short: 'Consumidor' },
};
