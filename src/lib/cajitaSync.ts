const CAJITA_SYNC_KEY = 'dlm:cajita:v1';

export function announceCajitaChanged() {
  try {
    window.localStorage.setItem(CAJITA_SYNC_KEY, `changed:${Date.now()}`);
  } catch {
    // storage may be unavailable; the other tab picks up the cajita on the next reload
  }
}

export function subscribeCajitaChanged(onChange: () => void) {
  const sync = (event: StorageEvent) => {
    if (event.key !== CAJITA_SYNC_KEY || !event.newValue?.startsWith('changed:')) return;
    onChange();
  };
  window.addEventListener('storage', sync);
  return () => window.removeEventListener('storage', sync);
}
