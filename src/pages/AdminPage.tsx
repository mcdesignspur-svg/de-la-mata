import { useEffect, useRef, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useProfile } from '../auth/ProfileContext';
import { SessionCheckStatus } from '../components/SessionCheckStatus';
import { authErrorMessage, neon } from '../lib/neon';
import { useCatalog } from '../catalog/CatalogContext';
import { useRefreshOnVisible, useRefreshWhileVisible } from '../lib/useRefreshOnVisible';
import { formatPhone } from '../lib/phone';
import { formatOrderDate } from '../lib/orderStatus';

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
  vouched_by_bonafide: string | null;
  cuerdas: number | string | null;
  produces: string | null;
  monthly_estimate: string | null;
  created_at: string;
  status: string;
};

function applicationDetails(row: PendingRow): [string, string][] {
  const cuerdas = Number(row.cuerdas ?? 0);
  const voucher = [row.vouched_by_name, row.vouched_by_bonafide].filter(Boolean).join(' · ');
  const details: [string, string | null][] = [
    ['Pueblo', row.town],
    ['Finca', row.farm_name],
    ['Cuerdas', cuerdas > 0 ? String(cuerdas) : null],
    ['Número Bonafide', row.bonafide_id],
    ['Qué produce', row.produces],
    ['Estimado mensual de venta', row.monthly_estimate],
    ['Recomendado por', voucher],
  ];
  return details.filter((detail): detail is [string, string] => Boolean(detail[1]?.trim()));
}

function labelRole(role: string): string {
  if (role === 'bonafide') return 'Bonafide';
  if (role === 'patio') return 'Cosecha de Patio';
  return role;
}

function errorText(error: unknown, fallback: string): string {
  const message = authErrorMessage(error);
  return error && typeof error === 'object' && 'message' in error && message === error.message ? fallback : message;
}

async function readStatus(id: string): Promise<{ status: string | null; error: unknown }> {
  const { data, error } = await neon.from('profiles').select('status').eq('user_id', id).maybeSingle();
  return { status: (data as { status: string } | null)?.status ?? null, error };
}

function alreadyReviewed(name: string, status: string | null): string {
  if (status === 'active') return `La cuenta de ${name} ya estaba aprobada. No cambiamos nada.`;
  if (status === 'rejected') return `La cuenta de ${name} ya estaba rechazada. No cambiamos nada.`;
  return `La cuenta de ${name} ya no está pendiente.`;
}

export function AdminPage() {
  const { profile, loading, userId, sessionError, ensureSession } = useProfile();
  const { reload } = useCatalog();
  const [rows, setRows] = useState<PendingRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loadingRows, setLoadingRows] = useState(true);
  const loadedRef = useRef(false);
  const loadId = useRef(0);
  const [reviewing, setReviewing] = useState<{ id: string; status: 'active' | 'rejected' } | null>(null);
  const reviewingRef = useRef(false);
  const [reviewError, setReviewError] = useState<{ id: string; name: string; message: string } | null>(null);
  const [reviewed, setReviewed] = useState<string | null>(null);

  const load = async () => {
    const request = ++loadId.current;
    const { data, error: queryError } = await neon
      .from('profiles')
      .select('user_id, role, name, email, phone, town, farm_name, bonafide_id, vouched_by_name, vouched_by_bonafide, cuerdas, produces, monthly_estimate, created_at, status')
      .in('role', ['bonafide', 'patio'])
      .eq('status', 'pending')
      .order('created_at');
    if (request !== loadId.current) return;
    setLoadingRows(false);
    if (queryError) {
      if (!loadedRef.current) setError(errorText(queryError, 'Inténtalo de nuevo en un momento.'));
      return;
    }
    loadedRef.current = true;
    setRows((data ?? []) as PendingRow[]);
    setError(null);
  };

  useEffect(() => {
    if (profile?.isAdmin) void load();
  }, [profile?.isAdmin]);
  useRefreshOnVisible(() => { void load(); }, Boolean(profile?.isAdmin));
  useRefreshWhileVisible(() => { void load(); }, Boolean(profile?.isAdmin));

  const review = async (row: PendingRow, status: 'active' | 'rejected') => {
    if (reviewingRef.current) return;
    if (status === 'rejected' && !window.confirm('¿Rechazar esta cuenta? No podrá publicar cosecha.')) return;
    const id = row.user_id;
    const fail = (message: string) => setReviewError({ id, name: row.name, message });
    reviewingRef.current = true;
    setReviewing({ id, status });
    setReviewError(null);
    setReviewed(null);
    try {
      if (!(await ensureSession())) {
        fail('Tu sesión terminó. Entra otra vez para revisar la cuenta.');
        return;
      }
      const finish = async (message: string, finalStatus: string | null) => {
        // Drop any list refresh that started before this review.
        loadId.current += 1;
        setRows(current => current.filter(item => item.user_id !== id));
        setReviewed(message);
        await Promise.all([load(), finalStatus === 'active' ? reload() : Promise.resolve()]);
      };
      const done = status === 'active' ? `Aprobaste la cuenta de ${row.name}.` : `Rechazaste la cuenta de ${row.name}.`;

      // Another admin may have reviewed this account since the list loaded.
      const before = await readStatus(id);
      if (before.error) {
        fail(errorText(before.error, 'No se pudo guardar la revisión.'));
        return;
      }
      if (before.status !== 'pending') {
        await finish(alreadyReviewed(row.name, before.status), before.status);
        return;
      }
      const { error: rpcError } = await neon.rpc('review_profile', {
        p_user_id: id,
        p_status: status,
      });
      if (rpcError) {
        // The review may have been saved even though the answer never arrived.
        const after = await readStatus(id);
        if (!after.error && after.status !== 'pending') {
          await finish(after.status === status ? done : alreadyReviewed(row.name, after.status), after.status);
          return;
        }
        fail(errorText(rpcError, 'No se pudo guardar la revisión.'));
        await load();
        return;
      }
      await finish(done, status);
    } catch (err) {
      fail(errorText(err, 'No se pudo guardar la revisión.'));
    } finally {
      reviewingRef.current = false;
      setReviewing(null);
    }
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
      {reviewed && <p role="status" style={{ color: 'var(--savia)' }}>{reviewed}</p>}
      {reviewError && !rows.some(row => row.user_id === reviewError.id) && (
        <p role="alert" style={{ color: 'var(--tierra)' }}>No pudimos confirmar la revisión de {reviewError.name}. {reviewError.message}</p>
      )}
      {loadingRows ? (
        <div className="card card-pad" style={{ marginTop: 24 }}>Cargando cuentas…</div>
      ) : error ? (
        <div className="card card-pad" style={{ marginTop: 24 }}>
          <p style={{ margin: '0 0 4px', fontWeight: 600 }}>No pudimos cargar las cuentas pendientes.</p>
          <p style={{ margin: '0 0 12px', color: 'var(--tierra)' }}>{error}</p>
          <button
            type="button"
            className="btn btn-primary"
            style={{ minHeight: 44 }}
            onClick={() => {
              setLoadingRows(true);
              void load();
            }}
          >
            Intentar de nuevo
          </button>
        </div>
      ) : rows.length === 0 ? (
        <div className="card card-pad" style={{ marginTop: 24 }}>No hay cuentas pendientes.</div>
      ) : (
        <div style={{ display: 'grid', gap: 12, marginTop: 24 }}>
          {rows.map(row => (
            <div key={row.user_id} className="card card-pad">
              <div className="eyebrow">
                {labelRole(row.role)}
                {row.created_at ? ` · ${formatOrderDate(row.created_at, true)}` : ''}
              </div>
              <div style={{ fontWeight: 600, marginTop: 6, overflowWrap: 'anywhere' }}>{row.name}</div>
              <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4, overflowWrap: 'anywhere' }}>
                {row.email}
                {row.phone ? ` · ${formatPhone(row.phone)}` : ''}
              </div>
              <dl style={{ margin: '12px 0 0', display: 'grid', gap: 6, fontSize: 14 }}>
                {applicationDetails(row).map(([label, value]) => (
                  <div key={label} style={{ display: 'flex', flexWrap: 'wrap', gap: '0 8px' }}>
                    <dt style={{ color: 'var(--muted)' }}>{label}:</dt>
                    <dd style={{ margin: 0, minWidth: 0, overflowWrap: 'anywhere' }}>{value}</dd>
                  </div>
                ))}
              </dl>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                <button type="button" className="btn btn-primary" disabled={Boolean(reviewing)} onClick={() => void review(row, 'active')}>
                  {reviewing?.id === row.user_id && reviewing.status === 'active' ? 'Aprobando…' : 'Aprobar'}
                </button>
                <button type="button" className="btn btn-ghost" disabled={Boolean(reviewing)} onClick={() => void review(row, 'rejected')}>
                  {reviewing?.id === row.user_id && reviewing.status === 'rejected' ? 'Rechazando…' : 'Rechazar'}
                </button>
              </div>
              {reviewError?.id === row.user_id && (
                <p role="alert" style={{ margin: '10px 0 0', fontSize: 14, color: 'var(--tierra)' }}>{reviewError.message}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
