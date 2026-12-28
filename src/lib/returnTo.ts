const ALLOWED = new Set(['/checkout', '/cajita', '/cuenta', '/admin', '/mercado', '/mapa', '/agricultores']);

/** Keep post-login redirects on this app. Reject open redirects and unknown paths. */
export function safeReturnTo(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\') || value.includes('..') || value.includes(':')) {
    return null;
  }
  const path = pathOf(value);
  if (ALLOWED.has(path) || isFarmPath(path)) return value;
  return null;
}

function pathOf(value: string): string {
  return value.split(/[?#]/)[0] ?? '';
}

/** The browser encodes letters like ñ in the address, so check the decoded farm name. */
function isFarmPath(path: string): boolean {
  if (!path.startsWith('/finca/')) return false;
  try {
    return /^[\p{L}\p{N}-]+$/u.test(decodeURIComponent(path.slice('/finca/'.length)));
  } catch {
    return false;
  }
}

export function loginHref(returnTo: string): string {
  const next = safeReturnTo(returnTo);
  return next ? `/entrar?siguiente=${encodeURIComponent(next)}` : '/entrar';
}

/** Closing login should not bounce back into a page that immediately asks to sign in again. */
export function loginExitTo(returnTo: string | null): string {
  if (!returnTo) return '/';
  const path = pathOf(returnTo);
  if (path === '/cuenta' || path === '/admin') return '/';
  return returnTo;
}

export function recuperarHref(returnTo: string | null): string {
  const next = safeReturnTo(returnTo);
  return next ? `/recuperar?siguiente=${encodeURIComponent(next)}` : '/recuperar';
}

/** The reset email should land on the new-password page and keep the page the person came from. */
export function nuevaContrasenaHref(returnTo: string | null): string {
  const next = safeReturnTo(returnTo);
  return next ? `/nueva-contrasena?siguiente=${encodeURIComponent(next)}` : '/nueva-contrasena';
}

/** Pages a buyer uses while reserving. Creating an account from here should stay on the consumer path. */
export function isBuyerReturn(returnTo: string | null): boolean {
  if (!returnTo) return false;
  const path = pathOf(returnTo);
  return path === '/checkout' || path === '/cajita';
}

export function withReturnTo(path: string, returnTo: string | null): string {
  const next = safeReturnTo(returnTo);
  if (!next) return path;
  const join = path.includes('?') ? '&' : '?';
  return `${path}${join}siguiente=${encodeURIComponent(next)}`;
}

export function formatTodayPR(from = new Date()): string {
  return from.toLocaleDateString('es-PR', {
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Puerto_Rico',
  });
}

export function formatMonthPR(from = new Date()): string {
  return from.toLocaleDateString('es-PR', {
    month: 'long',
    timeZone: 'America/Puerto_Rico',
  });
}

/** First instant of the current month in Puerto Rico. The island stays on UTC-4 all year. */
export function puertoRicoMonthStart(from = new Date()): Date {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Puerto_Rico',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(from);
  const value = (type: string) => parts.find(part => part.type === type)?.value ?? '';
  return new Date(`${value('year')}-${value('month')}-01T00:00:00-04:00`);
}

export function greetingForNow(from = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    hourCycle: 'h23',
    timeZone: 'America/Puerto_Rico',
  }).format(from));
  if (hour < 5 || hour >= 19) return 'Buenas noches';
  if (hour < 12) return 'Buenos días';
  return 'Buenas tardes';
}
