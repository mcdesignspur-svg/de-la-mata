import { Navigate } from 'react-router-dom';
import { useProfile } from '../../auth/ProfileContext';
import { SessionCheckStatus } from '../../components/SessionCheckStatus';
import { BonafideDashboard } from './BonafideDashboard';
import { PatioDashboard } from './PatioDashboard';
import { ConsumidorDashboard } from './ConsumidorDashboard';
import { PasswordSection } from './PasswordSection';
import { SessionSection } from './SessionSection';

export function AccountPage() {
  const { profile, loading, userId, sessionError } = useProfile();
  if (loading) return <section className="container page-hero"><h1>Cargando tu cuenta…</h1></section>;
  if (!userId && sessionError) return <SessionCheckStatus />;
  if (!userId) return <Navigate to="/entrar?siguiente=%2Fcuenta" replace/>;
  if (!profile) return <Navigate to="/onboarding" replace/>;
  if (profile.status === 'rejected') {
    return (
      <>
        <section className="container page-hero">
          <div className="eyebrow">Cuenta</div>
          <h1>Esta cuenta no fue aprobada.</h1>
          <p className="lede">Si crees que es un error, escribe a hola@delamata.pr.</p>
        </section>
        <SessionSection />
      </>
    );
  }

  return (
    <>
      {profile.type === 'bonafide' && <BonafideDashboard profile={profile}/>}
      {profile.type === 'patio' && <PatioDashboard profile={profile}/>}
      {profile.type === 'consumidor' && <ConsumidorDashboard profile={profile}/>}
      <PasswordSection />
      <SessionSection />
    </>
  );
}
