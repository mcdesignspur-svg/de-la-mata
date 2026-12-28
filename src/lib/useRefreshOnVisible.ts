import { useEffect, useRef } from 'react';

/** Reload when the person comes back to this screen or the connection returns, so stock or a status changed elsewhere is not left stale. */
export function useRefreshOnVisible(refresh: () => void, enabled = true) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    if (!enabled) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshRef.current();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [enabled]);
}

const LIVE_REFRESH_MS = 15000;

/** While this screen stays open, reload so a reservation or harvest changed on another phone shows up. */
export function useRefreshWhileVisible(refresh: () => void, enabled = true, intervalMs = LIVE_REFRESH_MS) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    if (!enabled) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshRef.current();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [enabled, intervalMs]);
}
