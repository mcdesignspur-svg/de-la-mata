import { Link } from 'react-router-dom';
import { Icons } from '../../components/primitives';
import type { BonafideProfile } from '../../auth/ProfileContext';
import { ProducerListings } from '../../components/ProducerListings';
import { SellerOrders } from '../../components/SellerOrders';
import { FarmerProfileEditor } from './FarmerProfileEditor';

export function BonafideDashboard({ profile }: { profile: BonafideProfile }) {
  return (
    <>
      <section className="container page-hero">
        <div className="eyebrow">Panel · Bonafide</div>
        <h1 style={{ marginBottom: 8 }}>
          Hola, {profile.name.split(' ')[0]}.
        </h1>
        <p className="lede" style={{ margin: 0 }}>
          {profile.farmName} · {profile.town} · {profile.cuerdas} {profile.cuerdas === 1 ? 'cuerda' : 'cuerdas'}
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
          <span className="badge badge-bonafide">{Icons.check(11, '#E8A33D')} Bonafide · {profile.bonafideId}</span>
          <span className="badge badge-soft">{profile.status === 'active' ? 'Cuenta activa' : 'Pendiente de revisión'}</span>
        </div>
        {profile.farmSlug && profile.status === 'active' && (
          <Link to={`/finca/${profile.farmSlug}`} className="btn btn-ghost" style={{ marginTop: 16 }}>
            Ver mi ficha pública
          </Link>
        )}
      </section>
      <FarmerProfileEditor profile={profile} />
      <ProducerListings farmSlug={profile.farmSlug} pending={profile.status !== 'active'} />
      <SellerOrders farmSlug={profile.farmSlug} />
    </>
  );
}
