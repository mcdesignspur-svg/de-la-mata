import { createClient } from '@neon/neon-js';
import { BetterAuthReactAdapter } from '@neon/neon-js/auth/react/adapters';

export let neonConfigured = false;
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

export function authErrorMessage(error: unknown): string {
  const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message
    : '';
  if (!neonConfigured || /failed to fetch|networkerror|load failed/i.test(message)) {
    return 'No pudimos conectar con la base de datos. Revisa la configuración e inténtalo de nuevo.';
  }
  if (/invalid email or password/i.test(message)) {
    return 'El correo o la contraseña no coinciden.';
  }
  if (/invalid password|incorrect password|current password/i.test(message)) {
    return 'La contraseña actual no coincide.';
  }
  if (/user already exists|already exists/i.test(message)) {
    return 'Ya existe una cuenta con ese correo.';
  }
  return message || 'No se pudo completar la solicitud.';
}
