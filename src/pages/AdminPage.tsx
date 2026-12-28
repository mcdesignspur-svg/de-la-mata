import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useProfile } from '../auth/ProfileContext';
import { SessionCheckStatus } from '../components/SessionCheckStatus';
import { neon } from '../lib/neon';
import { formatPhone } from '../lib/phone';

type PendingRow = {
  user_id: string;
  role: string;
  name: string;
  email: string;
  phone: string | null;
  town: string | null;
  farm_name: string | null;
  bonafide_id: string | null;
  vouched_by_name: string | null;
  status: string;
};

function labelRole(role: string): string {
  if (role === 'bonafide') return 'Bonafide';
  if (role === 'patio') return 'Cosecha de Patio';
  return role;
}

export function AdminPage() {
  const { profile, loading, userId, sessionError, ensureSession } = useProfile();
  const [rows, setRows] = useState<PendingRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loadingRows, setLoadingRows] = useState(false);

  const load = async () => {
    setLoadingRows(true);
    const { data, error: queryError } = await neon
      .from('profiles')
      .select('user_id, role, name, email, phone, town, farm_name, bonafide_id, vouched_by_name, status')
      .in('role', ['bonafide', 'patio'])
      .eq('status', 'pending')
      .order('created_at');
    setLoadingRows(false);
    if (queryError) setError('No se pudieron cargar las cuentas pendientes.');
    else {
      setRows((data ?? []) as PendingRow[]);
      setError(null);
    }
  };

  useEffect(() => {
    if (profile?.isAdmin) void load();
  }, [profile?.isAdmin]);

  const review = async (userId: string, status: 'active' | 'rejected') => {
    if (status === 'rejected' && !window.confirm('¿Rechazar esta cuenta? No podrá publicar cosecha.')) return;
    setError(null);
    if (!(await ensureSession())) {
      setError('Tu sesión terminó. Entra otra vez para revisar la cuenta.');
      return;
    }
    const { error: rpcError } = await neon.rpc('review_profile', {
      p_user_id: userId,
      p_status: status,
    });
    if (rpcError) setError('No se pudo guardar la revisión.');
    else await load();
  };

  if (loading) return <section className="container page-hero"><h1>Cargando…</h1></section>;
  if (!userId && sessionError) return <SessionCheckStatus eyebrow="Administración" />;
  if (!userId) return <Navigate to="/entrar?siguiente=%2Fadmin" replace />;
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
      {loadingRows ? (
        <div className="card card-pad" style={{ marginTop: 24 }}>Cargando cuentas…</div>
      ) : rows.length === 0 ? (
        <div className="card card-pad" style={{ marginTop: 24 }}>No hay cuentas pendientes.</div>
      ) : (
        <div style={{ display: 'grid', gap: 12, marginTop: 24 }}>
          {rows.map(row => (
            <div key={row.user_id} className="card card-pad">
              <div style={{ fontWeight: 600 }}>{row.name}</div>
              <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4, overflowWrap: 'anywhere' }}>
                {labelRole(row.role)} · {row.email}
                {row.phone ? ` · ${formatPhone(row.phone)}` : ''}
                {row.town ? ` · ${row.town}` : ''}
                {row.farm_name ? ` · ${row.farm_name}` : ''}
                {row.bonafide_id ? ` · ${row.bonafide_id}` : ''}
                {row.vouched_by_name ? ` · recomienda ${row.vouched_by_name}` : ''}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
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
