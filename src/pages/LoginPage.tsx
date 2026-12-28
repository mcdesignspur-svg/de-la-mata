import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { sessionEndedNotice, useProfile } from '../auth/ProfileContext';
import { authErrorMessage } from '../lib/neon';
import { isBuyerReturn, loginExitTo, recuperarHref, safeReturnTo, withReturnTo } from '../lib/returnTo';
import { OnboardingShell } from './onboarding/OnboardingShell';
import { useCatalog } from '../catalog/CatalogContext';
import { PasswordField } from '../components/PasswordField';

const EMAIL_KEY = 'dlm:entrar:correo';

function readLoginEmail(): string {
  try {
    return window.sessionStorage.getItem(EMAIL_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

function saveLoginEmail(value: string) {
  try {
    if (value) window.sessionStorage.setItem(EMAIL_KEY, value);
    else window.sessionStorage.removeItem(EMAIL_KEY);
  } catch {
    // sessionStorage may be unavailable
  }
}

export function LoginPage() {
  const { signIn, userId, loading, profile, sessionError, refresh } = useProfile();
  const { reload } = useCatalog();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeReturnTo(params.get('siguiente'));
  const location = useLocation();
  const incomingEmail = (location.state as { email?: string } | null)?.email?.trim() ?? '';
  const [email, setEmail] = useState(() => incomingEmail || readLoginEmail());
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    saveLoginEmail(email.trim());
  }, [email]);

  const buyerReturn = isBuyerReturn(next);
  const createTo = buyerReturn
    ? withReturnTo('/onboarding/consumidor', next)
    : withReturnTo('/onboarding', next);
  const finishProfileTo = buyerReturn ? createTo : withReturnTo('/onboarding', next);
  const afterLogin = next ?? (profile?.isAdmin ? '/admin' : '/cuenta');

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const signedIn = await signIn(email.trim(), password);
      if (!signedIn) {
        navigate(finishProfileTo, { replace: true });
        return;
      }
      navigate(next ?? (signedIn.isAdmin ? '/admin' : '/cuenta'), { replace: true });
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <OnboardingShell
        eyebrow="Cuenta"
        title="Cargando tu cuenta…"
        exitTo={loginExitTo(next)}
      >
        <p style={{ margin: 0, color: 'var(--muted)' }}>Un momento.</p>
      </OnboardingShell>
    );
  }
  if (profile) return <Navigate to={afterLogin} replace />;
  if (userId) return <Navigate to={finishProfileTo} replace />;
  if (sessionError) {
    return (
      <OnboardingShell
        eyebrow="Cuenta"
        title="No pudimos abrir tu cuenta."
        subtitle={sessionError}
        exitTo={loginExitTo(next)}
      >
        <button
          type="button"
          className="btn btn-primary"
          style={{ minHeight: 44 }}
          onClick={() => {
            void refresh().catch(() => undefined);
            void reload();
          }}
        >
          Intentar de nuevo
        </button>
      </OnboardingShell>
    );
  }

  return (
    <OnboardingShell
      eyebrow="Cuenta"
      title="Entra a De La Mata"
      subtitle={sessionEndedNotice()
        ? 'Tu sesión terminó. Entra otra vez con tu correo y la contraseña nueva.'
        : 'Usa el correo y la contraseña de tu cuenta.'}
      exitTo={loginExitTo(next)}
    >
      <form onSubmit={onSubmit} className="onboarding-field-grid">
        <div className="field">
          <label className="field-label" htmlFor="login-email">Correo</label>
          <input
            id="login-email"
            disabled={busy}
            className="field-input"
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="login-password">Contraseña</label>
          <PasswordField
            disabled={busy}
            id="login-password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            required
            minLength={8}
          />
        </div>
        {error && <p role="alert" style={{ color: 'var(--tierra)', margin: 0 }}>{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
        <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>
          <Link to={recuperarHref(next)} state={{ email: email.trim() }} className="text-link">Olvidé mi contraseña</Link>
        </p>
        <p style={{ fontSize: 13, color: 'var(--muted)', margin: 0 }}>
          ¿No tienes cuenta? <Link to={createTo} className="text-link">Crear una</Link>
        </p>
      </form>
    </OnboardingShell>
  );
}
