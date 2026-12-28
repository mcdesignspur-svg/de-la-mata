import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

const PREFIX = 'dlm:alta:';
const KINDS = ['consumidor', 'bonafide', 'patio'] as const;
type Kind = typeof KINDS[number];

export function clearSignupDrafts() {
  try {
    for (const kind of KINDS) {
      window.sessionStorage.removeItem(PREFIX + kind);
      window.sessionStorage.removeItem(PREFIX + kind + ':paso');
    }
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

const STEP_PREFIX = 'dlm:alta:';

export function readSignupStep(kind: Kind, max: number): number {
  try {
    const value = Number(window.sessionStorage.getItem(STEP_PREFIX + kind + ':paso'));
    return Number.isInteger(value) && value >= 1 && value <= max ? value : 1;
  } catch {
    return 1;
  }
}

export function saveSignupStep(kind: Kind, step: number) {
  try {
    window.sessionStorage.setItem(STEP_PREFIX + kind + ':paso', String(step));
  } catch {
    // sessionStorage may be unavailable
  }
}

/** After the first step is valid again, return to the step the person had reached. */
export function resumeSignupStep(saved: number, validThrough: (step: number) => boolean): number {
  let step = 2;
  while (step < saved && validThrough(step)) step += 1;
  return Math.min(step, Math.max(saved, 2));
}

export function readSignupPaso(value: string | null, max: number): number {
  const step = Number(value);
  return Number.isInteger(step) && step >= 1 && step <= max ? step : 1;
}

function signupSearch(current: URLSearchParams, step: number): URLSearchParams {
  const next = new URLSearchParams(current);
  if (step <= 1) next.delete('paso');
  else next.set('paso', String(step));
  return next;
}

/**
 * The signup step lives in the address so the phone's back button returns
 * to the previous step instead of leaving the form.
 */
export function useSignupHistory(kind: Kind, max: number, canStay: (step: number) => boolean) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const requested = readSignupPaso(params.get('paso'), max);
  let step = requested;
  while (step > 1 && !canStay(step)) step -= 1;

  const lastStep = useRef<number | null>(null);
  useEffect(() => {
    // StrictMode runs this twice on the first mount. Only save a real step change.
    if (lastStep.current === null || lastStep.current === step) {
      lastStep.current = step;
      return;
    }
    lastStep.current = step;
    saveSignupStep(kind, step);
  }, [kind, step]);

  useEffect(() => {
    if (step === requested) return;
    setParams(signupSearch(params, step), { replace: true });
  }, [params, requested, setParams, step]);

  const goTo = (next: number) => {
    setParams(signupSearch(params, next), { state: { alta: true } });
  };

  const goBack = () => {
    if (step <= 1) return;
    const pushed = Boolean((location.state as { alta?: boolean } | null)?.alta);
    if (pushed) navigate(-1);
    else setParams(signupSearch(params, step - 1), { replace: true });
  };

  return { step, params, goTo, goBack };
}
