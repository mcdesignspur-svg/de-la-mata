import { createClient } from '@neon/neon-js';
import { BetterAuthReactAdapter } from '@neon/neon-js/auth/react/adapters';

export let neonConfigured = false;
let neonAuthUrl = '';
export let neon = createClient({
  auth: {
    adapter: BetterAuthReactAdapter(),
    url: 'https://example.invalid/auth',
    allowAnonymous: true,
  },
  dataApi: {
    url: 'https://example.invalid/rest/v1',
  },
});

export async function initNeon(): Promise<void> {
  let authUrl = import.meta.env.VITE_NEON_AUTH_URL || '';
  let dataApiUrl = import.meta.env.VITE_NEON_DATA_API_URL || '';

  if (!authUrl || !dataApiUrl) {
    try {
      const response = await fetch('/api/config');
      if (response.ok) {
        const body = await response.json() as { authUrl?: string; dataApiUrl?: string };
        authUrl = authUrl || body.authUrl || '';
        dataApiUrl = dataApiUrl || body.dataApiUrl || '';
      }
    } catch {
      // Local Vite has no /api/config. The catalog screen explains the missing setup.
    }
  }

  neonConfigured = Boolean(authUrl && dataApiUrl);
  neonAuthUrl = authUrl;
  if (!neonConfigured) return;

  neon = createClient({
    auth: {
      adapter: BetterAuthReactAdapter(),
      url: authUrl,
      allowAnonymous: true,
    },
    dataApi: {
      url: dataApiUrl,
    },
  });
}

/** Ask the auth server, not the in-memory session cache, whether this browser is still signed in. */
export async function readLiveSession(): Promise<{ id: string; email: string } | null> {
  if (!neonAuthUrl) return null;
  const response = await fetch(`${neonAuthUrl.replace(/\/$/, '')}/get-session?disableCookieCache=true`, {
    credentials: 'include',
  });
  if (!response.ok) throw new Error('No se pudo comprobar la sesión.');
  const body = await response.json() as { user?: { id?: string; email?: string } } | null;
  const id = body?.user?.id?.trim() ?? '';
  const email = body?.user?.email?.trim() ?? '';
  if (!id || !email) return null;
  return { id, email };
}

export function authErrorMessage(error: unknown): string {
  const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message
    : '';
  if (!neonConfigured) {
    return 'Falta configurar la base de datos.';
  }
  if (/failed to fetch|networkerror|load failed|err_internet|offline/i.test(message)) {
    return 'No hay conexión. Revisa la red e inténtalo de nuevo.';
  }
  if (/invalid email or password/i.test(message)) {
    return 'El correo o la contraseña no coinciden.';
  }
  if (/invalid password|incorrect password|current password/i.test(message)) {
    return 'La contraseña actual no coincide.';
  }
  if (/user already exists|already exists|already registered/i.test(message)) {
    return 'Ya existe una cuenta con ese correo.';
  }
  if (/too many (email )?requests|rate limit/i.test(message)) {
    return 'Hiciste demasiados intentos. Espera un momento e inténtalo de nuevo.';
  }
  if (/invalid email address|invalid email$/i.test(message)) {
    return 'Revisa el correo. Ese formato no es válido.';
  }
  if (/password does not meet|password too (short|long)/i.test(message)) {
    return 'Esa contraseña no cumple los requisitos. Usa al menos 8 caracteres.';
  }
  return message || 'No se pudo completar la solicitud.';
}
