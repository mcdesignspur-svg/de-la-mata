import { useEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

export const scrollByEntry = new Map<string, number>();

let restoredEntry: string | null = null;

export function markRestored(key: string | null) {
  restoredEntry = key;
}

/** True when going back already put this history entry where the person left it. */
export function wasRestored(key: string): boolean {
  return restoredEntry === key;
}

function anchorId(hash: string): string {
  const raw = hash.slice(1);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Scrolls to the section named in the address once per visit. */
export function useAnchorScroll(ready: boolean, only?: string) {
  const { pathname, search, hash, key } = useLocation();
  const navigationType = useNavigationType();
  const handled = useRef<{ key: string; target: string; search: string } | null>(null);

  useEffect(() => {
    if (!ready) return;
    const previous = handled.current;
    if (previous?.key === key) return;
    const target = `${pathname}${hash}`;
    handled.current = { key, target, search };
    if (!hash || (only && hash !== only)) return;
    if (wasRestored(key)) return;
    // Changing filters on the same page keeps the section in the address but should not jump again.
    if (previous?.target === target && (previous.search !== search || navigationType === 'POP')) return;
    document.getElementById(anchorId(hash))?.scrollIntoView({ block: 'start' });
  }, [ready, only, pathname, search, hash, key, navigationType]);
}
