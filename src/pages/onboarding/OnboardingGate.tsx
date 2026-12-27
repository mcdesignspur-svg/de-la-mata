import type { ReactNode } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useProfile } from '../../auth/ProfileContext';
import { safeReturnTo } from '../../lib/returnTo';
import { OnboardingShell } from './OnboardingShell';

export function OnboardingGate({ children }: { children: ReactNode }) {
  const { profile, loading } = useProfile();
  const [params] = useSearchParams();
  const returnTo = safeReturnTo(params.get('siguiente'));

  if (loading) {
    return (
      <OnboardingShell
        eyebrow="Cuenta"
        title="Cargando tu cuenta…"
        exitTo="/"
      >
        <p style={{ margin: 0, color: 'var(--muted)' }}>Un momento.</p>
      </OnboardingShell>
    );
  }

  if (profile) {
    const accountTo = profile.isAdmin ? '/admin' : '/cuenta';
    return <Navigate to={returnTo ?? accountTo} replace />;
  }

  return children;
}
