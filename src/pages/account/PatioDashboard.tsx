import type { PatioProfile } from '../../auth/ProfileContext';
import { ProducerListings } from '../../components/ProducerListings';
import { SellerOrders } from '../../components/SellerOrders';

const MONTHLY_CAP = 500;

export function PatioDashboard({ profile }: { profile: PatioProfile }) {
  return (
    <>
      <section className="container page-hero">
        <div className="eyebrow">Panel · Cosecha de Patio</div>
        <h1 style={{ marginBottom: 8 }}>
          Hola, {profile.name.split(' ')[0]}.
        </h1>
        <p className="lede" style={{ margin: 0 }}>
          Patio en {profile.town}. Recomendado por <strong>{profile.vouchedByName}</strong>.
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
          <span className="badge" style={{ background: '#FAEBC2', color: '#5a4a2a' }}>
            Cosecha de Patio
          </span>
          <span className="badge badge-soft">{profile.status === 'active' ? 'Cuenta activa' : 'Pendiente de revisión'}</span>
        </div>
      </section>

      <section className="container" style={{ marginBottom: 32 }}>
        <div className="card card-pad">
          <div className="eyebrow">Tope mensual</div>
          <p style={{ margin: '8px 0 0', fontSize: 14, color: 'var(--ink-soft)' }}>
            El tier Patio tiene un tope de ${MONTHLY_CAP} al mes. La reserva se rechaza si el pedido lo pasa.
          </p>
        </div>
      </section>

      <ProducerListings farmSlug={profile.farmSlug} pending={profile.status !== 'active'} />
      <SellerOrders farmSlug={profile.farmSlug} />
    </>
  );
}
