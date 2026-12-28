import { Link } from 'react-router-dom';
import { useProfile } from '../auth/ProfileContext';

export function FarmerShopNote({ farmSlug }: { farmSlug?: string }) {
  const { profile } = useProfile();
  if (profile?.type !== 'bonafide' && profile?.type !== 'patio') return null;
  const own = Boolean(farmSlug) && profile.farmSlug === farmSlug;
  return (
    <div className="card card-pad" style={{ padding: 16, marginBottom: 16 }}>
      <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-soft)' }}>
        {own
          ? 'Así ven los compradores tu finca. Para cambiar la cosecha, usa tu panel.'
          : 'Estás viendo el mercado con tu cuenta de agricultor. Para reservar hace falta una cuenta de consumidor.'}
      </p>
      {own && (
        <Link to="/cuenta#publicar" className="btn btn-ghost" style={{ marginTop: 12 }}>Editar mi cosecha</Link>
      )}
    </div>
  );
}
