import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useProfile } from '../auth/ProfileContext';
import { neon } from '../lib/neon';

type PendingRow = {
  user_id: string;
  role: string;
  name: string;
  email: string;
  town: string | null;
  farm_name: string | null;
  bonafide_id: string | null;
  vouched_by_name: string | null;
  status: string;
};

export function AdminPage() {
  const { profile, loading } = useProfile();
  const [rows, setRows] = useState<PendingRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const { data, error: queryError } = await neon
      .from('profiles')
      .select('user_id, role, name, email, town, farm_name, bonafide_id, vouched_by_name, status')
      .in('role', ['bonafide', 'patio'])
      .eq('status', 'pending')
      .order('created_at');
    if (queryError) setError(queryError.message);
    else setRows((data ?? []) as PendingRow[]);
  };

  useEffect(() => {
    if (profile?.isAdmin) void load();
  }, [profile?.isAdmin]);

  const review = async (userId: string, status: 'active' | 'rejected') => {
    setError(null);
    const { error: rpcError } = await neon.rpc('review_profile', {
      p_user_id: userId,
      p_status: status,
    });
    if (rpcError) setError(rpcError.message);
    else await load();
  };

  if (loading) return <section className="container page-hero"><h1>Cargando…</h1></section>;
  if (!profile?.isAdmin) {
    return (
      <section className="container page-hero">
        <h1>Esta página es para administración.</h1>
        <Link to="/" className="btn btn-primary" style={{ marginTop: 16 }}>Volver al inicio</Link>
      </section>
    );
  }

  return (
    <section className="container page-hero" style={{ marginBottom: 80 }}>
      <div className="eyebrow">Administración</div>
      <h1>Cuentas por revisar</h1>
      <p className="lede">Bonafide y Patio quedan pendientes hasta que se aprueban. El número Bonafide se guarda; no se consulta un registro externo.</p>
      {error && <p style={{ color: 'var(--tierra)' }}>{error}</p>}
      {rows.length === 0 ? (
        <div className="card card-pad" style={{ marginTop: 24 }}>No hay cuentas pendientes.</div>
      ) : (
        <div style={{ display: 'grid', gap: 12, marginTop: 24 }}>
          {rows.map(row => (
            <div key={row.user_id} className="card card-pad">
              <div style={{ fontWeight: 600 }}>{row.name}</div>
              <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>
                {row.role} · {row.email} · {row.town}
                {row.farm_name ? ` · ${row.farm_name}` : ''}
                {row.bonafide_id ? ` · ${row.bonafide_id}` : ''}
                {row.vouched_by_name ? ` · recomienda ${row.vouched_by_name}` : ''}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button type="button" className="btn btn-primary" onClick={() => void review(row.user_id, 'active')}>Aprobar</button>
                <button type="button" className="btn btn-ghost" onClick={() => void review(row.user_id, 'rejected')}>Rechazar</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
