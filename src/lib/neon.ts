import { createClient } from '@neon/neon-js';
import { BetterAuthReactAdapter } from '@neon/neon-js/auth/react/adapters';

const authUrl = import.meta.env.VITE_NEON_AUTH_URL;
const dataApiUrl = import.meta.env.VITE_NEON_DATA_API_URL;

export const neonConfigured = Boolean(authUrl && dataApiUrl);

export const neon = createClient({
  auth: {
    adapter: BetterAuthReactAdapter(),
    url: authUrl || 'https://example.invalid/auth',
    allowAnonymous: true,
  },
  dataApi: {
    url: dataApiUrl || 'https://example.invalid/rest/v1',
  },
});

export function authErrorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'No se pudo completar la solicitud.';
}
