import { Navigate } from 'react-router-dom';
import { useProfile } from '../../auth/ProfileContext';
import { BonafideDashboard } from './BonafideDashboard';
import { PatioDashboard } from './PatioDashboard';
import { ConsumidorDashboard } from './ConsumidorDashboard';

export function AccountPage() {
  const { profile, loading, userId } = useProfile();
  if (loading) return <section className="container page-hero"><h1>Cargando tu cuenta…</h1></section>;
  if (!userId) return <Navigate to="/entrar" replace/>;
  if (!profile) return <Navigate to="/onboarding" replace/>;
  if (profile.status === 'rejected') {
    return (
      <section className="container page-hero">
        <div className="eyebrow">Cuenta</div>
        <h1>Esta cuenta no fue aprobada.</h1>
        <p className="lede">Si crees que es un error, escribe a hola@delamata.pr.</p>
      </section>
    );
  }

  switch (profile.type) {
    case 'bonafide':   return <BonafideDashboard profile={profile}/>;
    case 'patio':      return <PatioDashboard profile={profile}/>;
    case 'consumidor': return <ConsumidorDashboard profile={profile}/>;
  }
}
