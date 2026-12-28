import { useEffect, useState } from 'react';

const PREFIX = 'dlm:alta:';
const KINDS = ['consumidor', 'bonafide', 'patio'] as const;
type Kind = typeof KINDS[number];

export function clearSignupDrafts() {
  try {
    for (const kind of KINDS) window.sessionStorage.removeItem(PREFIX + kind);
  } catch {
    // sessionStorage may be unavailable
  }
}

function readDraft<T extends { password: string }>(kind: Kind, empty: T): T {
  try {
    const raw = window.sessionStorage.getItem(PREFIX + kind);
    if (!raw) return empty;
    const stored = JSON.parse(raw) as Record<string, unknown>;
    const next = { ...empty };
    for (const key of Object.keys(empty) as (keyof T)[]) {
      if (key === 'password') continue;
      const value = stored[key as string];
      if (typeof value === typeof empty[key]) next[key] = value as T[keyof T];
    }
    return next;
  } catch {
    return empty;
  }
}

/** Keeps what was typed during signup for this tab. The password is never stored. */
export function useSignupDraft<T extends { password: string }>(kind: Kind, empty: T) {
  const [draft, setDraft] = useState<T>(() => readDraft(kind, empty));
  // The password is never stored, so a restored draft needs it typed again.
  const [passwordNeeded] = useState(() => {
    const restored = readDraft(kind, empty);
    return (Object.keys(empty) as (keyof T)[]).some(key => key !== 'password' && restored[key] !== empty[key]);
  });
  useEffect(() => {
    const { password: _password, ...rest } = draft;
    try {
      window.sessionStorage.setItem(PREFIX + kind, JSON.stringify(rest));
    } catch {
      // sessionStorage may be unavailable
    }
  }, [kind, draft]);
  return [draft, setDraft, passwordNeeded] as const;
}
