const ORDER_SYNC_KEY = 'dlm:orders:v1';

export function announceOrderChanged() {
  try {
    window.localStorage.setItem(ORDER_SYNC_KEY, `changed:${Date.now()}`);
  } catch {
    // storage may be unavailable; the other tab picks up the reservation on the next reload
  }
}

export function subscribeOrderChanged(onChange: () => void) {
  const sync = (event: StorageEvent) => {
    if (event.key !== ORDER_SYNC_KEY || !event.newValue?.startsWith('changed:')) return;
    onChange();
  };
  window.addEventListener('storage', sync);
  return () => window.removeEventListener('storage', sync);
}
