const PREFIX = 'dlm:datos:';

export function readProfileDraft(userId: string): Record<string, unknown> | null {
  try {
    const raw = window.sessionStorage.getItem(PREFIX + userId);
    if (!raw) return null;
    const stored = JSON.parse(raw) as unknown;
    return stored && typeof stored === 'object' ? stored as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export function saveProfileDraft(userId: string, draft: Record<string, string>) {
  try {
    window.sessionStorage.setItem(PREFIX + userId, JSON.stringify(draft));
  } catch {
    // sessionStorage may be unavailable
  }
}

export function clearProfileDraft(userId: string) {
  try {
    window.sessionStorage.removeItem(PREFIX + userId);
  } catch {
    // sessionStorage may be unavailable
  }
}

export function draftText(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}
