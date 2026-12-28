const PREFIX = 'dlm:telefono:';

export function readPhoneDraft(userId: string): string {
  try {
    return window.sessionStorage.getItem(PREFIX + userId)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function savePhoneDraft(userId: string, phone: string) {
  try {
    const value = phone.trim();
    if (value) window.sessionStorage.setItem(PREFIX + userId, phone);
    else window.sessionStorage.removeItem(PREFIX + userId);
  } catch {
    // sessionStorage may be unavailable
  }
}

export function clearPhoneDraft(userId: string) {
  try {
    window.sessionStorage.removeItem(PREFIX + userId);
  } catch {
    // sessionStorage may be unavailable
  }
}
