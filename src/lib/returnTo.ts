const ALLOWED = new Set(['/checkout', '/cajita', '/cuenta', '/mercado', '/mapa', '/agricultores']);

/** Keep post-login redirects on this app. Reject open redirects and unknown paths. */
export function safeReturnTo(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\') || value.includes('..') || value.includes(':')) {
    return null;
  }
  const path = value.split('?')[0] ?? '';
  if (ALLOWED.has(path) || /^\/finca\/[a-z0-9-]+$/.test(path)) return value;
  return null;
}

export function loginHref(returnTo: string): string {
  const next = safeReturnTo(returnTo);
  return next ? `/entrar?siguiente=${encodeURIComponent(next)}` : '/entrar';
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

export function greetingForNow(from = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    hourCycle: 'h23',
    timeZone: 'America/Puerto_Rico',
  }).format(from));
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}
