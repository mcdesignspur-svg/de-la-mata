import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PatioProfile } from '../../auth/ProfileContext';
import { ProducerListings } from '../../components/ProducerListings';
import { SellerOrders } from '../../components/SellerOrders';
import { FarmerProfileEditor } from './FarmerProfileEditor';
import { authErrorMessage, neon } from '../../lib/neon';
import { formatMonthPR, puertoRicoMonthStart } from '../../lib/returnTo';
import { useRefreshOnVisible, useRefreshWhileVisible } from '../../lib/useRefreshOnVisible';
import { subscribeOrderChanged } from '../../lib/orderSync';

const MONTHLY_CAP = 500;

export function PatioDashboard({ profile }: { profile: PatioProfile }) {
  const [sold, setSold] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loadedRef = useRef(false);
  const fail = (loadError: { message: string }) => {
    if (loadedRef.current) return;
    const message = authErrorMessage(loadError);
    setError(message !== loadError.message ? message : 'No pudimos calcular lo reservado este mes.');
  };

  const loadSold = async () => {
    if (!profile.farmSlug) {
      setSold(0);
      return;
    }
    const { data: items, error: itemError } = await neon
      .from('order_items')
      .select('order_id, line_total')
      .eq('farm_slug', profile.farmSlug);
    if (itemError) {
      fail(itemError);
      return;
    }
    const rows = (items ?? []) as { order_id: string; line_total: number }[];
    const ids = [...new Set(rows.map(row => row.order_id))];
    if (ids.length === 0) {
      setSold(0);
      loadedRef.current = true;
      setError(null);
      return;
    }
    const { data: orders, error: orderError } = await neon
      .from('orders')
      .select('id, status, created_at')
      .in('id', ids)
      .neq('status', 'cancelado')
      .gte('created_at', puertoRicoMonthStart().toISOString());
    if (orderError) {
      fail(orderError);
      return;
    }
    const active = new Set(((orders ?? []) as { id: string }[]).map(order => order.id));
    const total = rows
      .filter(row => active.has(row.order_id))
      .reduce((sum, row) => sum + Number(row.line_total), 0);
    setSold(total);
    loadedRef.current = true;
    setError(null);
  };

  useEffect(() => { void loadSold(); }, [profile.farmSlug]);
  useRefreshOnVisible(() => { void loadSold(); }, Boolean(profile.farmSlug));
  useRefreshWhileVisible(() => { void loadSold(); }, Boolean(profile.farmSlug));
  const loadSoldRef = useRef(loadSold);
  loadSoldRef.current = loadSold;
  useEffect(() => subscribeOrderChanged(() => { void loadSoldRef.current(); }), []);

  const used = sold ?? 0;
  const remaining = Math.max(0, MONTHLY_CAP - used);
  const pct = Math.min(100, Math.round((used / MONTHLY_CAP) * 100));
  const monthName = formatMonthPR();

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
        {profile.farmSlug && profile.status === 'active' && (
          <Link to={`/finca/${profile.farmSlug}`} className="btn btn-ghost" style={{ marginTop: 16 }}>
            Ver mi ficha pública
          </Link>
        )}
      </section>

      <section className="container" style={{ marginBottom: 32 }}>
        <div className="card card-pad">
          <div className="eyebrow">Tope mensual</div>
          {error && sold == null ? (
            <>
              <p style={{ color: 'var(--tierra)', margin: '8px 0 12px' }}>{error}</p>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: 44 }}
                onClick={() => {
                  setError(null);
                  void loadSold();
                }}
              >
                Intentar de nuevo
              </button>
            </>
          ) : (
          <>
          <p style={{ margin: '8px 0 0', fontSize: 14, color: 'var(--ink-soft)' }}>
            {sold == null
              ? `Calculando lo reservado en ${monthName}…`
              : `Llevas $${used.toFixed(2)} de $${MONTHLY_CAP} en ${monthName}. Te quedan $${remaining.toFixed(2)}.`}
          </p>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={MONTHLY_CAP}
            aria-valuenow={Math.round(used)}
            style={{ marginTop: 12, height: 8, borderRadius: 100, background: 'var(--crema)', overflow: 'hidden' }}
          >
            <div style={{ width: `${pct}%`, height: '100%', background: remaining === 0 ? 'var(--tierra)' : 'var(--cosecha)' }} />
          </div>
          </>
          )}
          <p style={{ margin: '10px 0 0', fontSize: 13, color: 'var(--muted)' }}>
            El mes se cuenta en hora de Puerto Rico. La reserva se rechaza si el pedido pasa de ${MONTHLY_CAP} en {monthName}. Los pedidos cancelados no cuentan.
          </p>
        </div>
      </section>

      <FarmerProfileEditor profile={profile} />
      <ProducerListings farmSlug={profile.farmSlug} pending={profile.status !== 'active'} />
      <SellerOrders farmSlug={profile.farmSlug} />
    </>
  );
}
