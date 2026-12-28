import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icons } from '../components/primitives';
import { useCatalog } from '../catalog/CatalogContext';
import { CatalogStatus } from '../components/CatalogStatus';
import { useCart } from '../cart/CartContext';
import { useProfile } from '../auth/ProfileContext';
import { neon } from '../lib/neon';
import { formatPickupDate, formatPickupWhen, formatSchedule, labelPickupType, pickupHours, pickupMoment, pickupStillToday, pickupTodayLabel, readPickupChoice, savePickupChoice } from '../lib/pickup';
import { labelOrderStatus } from '../lib/orderStatus';
import { labelCajitaSize } from '../lib/cajita';
import { useRefreshOnVisible, useRefreshWhileVisible } from '../lib/useRefreshOnVisible';
import { subscribeCajitaChanged } from '../lib/cajitaSync';
import { subscribeOrderChanged } from '../lib/orderSync';
import { PickupDirectionsLink } from '../components/PickupDirectionsLink';

type OpenOrder = {
  id: string;
  status: string;
  pickup_id: string;
};

type OpenCajita = {
  id: string;
  size: string;
  status: string;
  pickup_id: string;
};

export function MapaPage() {
  const { pickupPoints, getPickupById } = useCatalog();
  const { itemCount } = useCart();
  const { profile, userId, loading: sessionLoading } = useProfile();
  const [params, setParams] = useSearchParams();
  const requestedPickup = params.get('punto') ?? '';
  const [selectedPickup, setSelectedPickup] = useState('');
  const [openOrders, setOpenOrders] = useState<OpenOrder[]>([]);
  const [cajita, setCajita] = useState<OpenCajita | null>(null);
  const [ordersReady, setOrdersReady] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);
  const preferred = [
    selectedPickup,
    requestedPickup,
    openOrders[0]?.pickup_id,
    cajita?.status === 'reservada' ? cajita.pickup_id : undefined,
    readPickupChoice(),
    profile?.type === 'consumidor' ? profile.pickupId : undefined,
  ];
  const active = preferred.map(id => pickupPoints.find(p => p.id === id)).find(Boolean) ?? pickupPoints[0];
  const shownId = active?.id ?? '';
  const pinPositions = useMemo(() => spreadPins(pickupPoints), [pickupPoints]);
  const pickupIds = pickupPoints.map(point => point.id).join(',');
  const openOrder = openOrders[0];
  const openPickup = openOrder ? getPickupById(openOrder.pickup_id) : undefined;
  const cajitaPickup = cajita ? getPickupById(cajita.pickup_id) : undefined;
  const openPickupIds = useMemo(() => new Set(openOrders.map(order => order.pickup_id)), [openOrders]);
  const orderHere = Boolean(openOrder && openOrder.pickup_id === shownId);
  const cajitaHere = Boolean(cajita && cajita.pickup_id === shownId);
  const hasPickupNotice = openOrders.length > 0 || Boolean(cajita);

  useEffect(() => {
    if (sessionLoading) {
      setOrdersReady(false);
      return;
    }
    if (!userId || profile?.type !== 'consumidor') {
      setOpenOrders([]);
      setCajita(null);
      setOrdersReady(true);
      return;
    }
    let cancelled = false;
    setOrdersReady(false);
    void Promise.all([
      neon
        .from('orders')
        .select('id, status, pickup_id')
        .eq('buyer_user_id', userId)
        .in('status', ['reservado', 'empacado'])
        .order('created_at', { ascending: false }),
      neon
        .from('cajita_reservations')
        .select('id, size, status, pickup_id')
        .eq('user_id', userId)
        .in('status', ['reservada', 'pausada'])
        .order('created_at', { ascending: false })
        .limit(1),
    ]).then(([orderResult, cajitaResult]) => {
      if (cancelled) return;
      setOpenOrders(orderResult.error ? [] : ((orderResult.data ?? []) as OpenOrder[]));
      setCajita(cajitaResult.error ? null : (((cajitaResult.data ?? []) as OpenCajita[])[0] ?? null));
      setOrdersReady(true);
    });
    return () => { cancelled = true; };
  }, [sessionLoading, userId, profile?.type]);

  const refreshPickupNotices = () => {
    if (sessionLoading || !userId || profile?.type !== 'consumidor') return;
    void Promise.all([
      neon
        .from('orders')
        .select('id, status, pickup_id')
        .eq('buyer_user_id', userId)
        .in('status', ['reservado', 'empacado'])
        .order('created_at', { ascending: false }),
      neon
        .from('cajita_reservations')
        .select('id, size, status, pickup_id')
        .eq('user_id', userId)
        .in('status', ['reservada', 'pausada'])
        .order('created_at', { ascending: false })
        .limit(1),
    ]).then(([orderResult, cajitaResult]) => {
      // A failed refresh keeps the notices already on screen.
      if (!orderResult.error) setOpenOrders((orderResult.data ?? []) as OpenOrder[]);
      if (!cajitaResult.error) setCajita(((cajitaResult.data ?? []) as OpenCajita[])[0] ?? null);
    });
  };
  useRefreshOnVisible(refreshPickupNotices, Boolean(!sessionLoading && userId && profile?.type === 'consumidor'));
  useRefreshWhileVisible(refreshPickupNotices, Boolean(!sessionLoading && userId && profile?.type === 'consumidor'));
  const reloadCajitaRef = useRef(() => {});
  reloadCajitaRef.current = () => {
    if (sessionLoading || !userId || profile?.type !== 'consumidor') return;
    void neon
      .from('cajita_reservations')
      .select('id, size, status, pickup_id')
      .eq('user_id', userId)
      .in('status', ['reservada', 'pausada'])
      .order('created_at', { ascending: false })
      .limit(1)
      .then(({ data, error }) => {
        if (!error) setCajita(((data ?? []) as OpenCajita[])[0] ?? null);
      });
  };
  useEffect(() => subscribeCajitaChanged(() => { reloadCajitaRef.current(); }), []);
  const reloadOrdersRef = useRef(() => {});
  reloadOrdersRef.current = () => {
    if (sessionLoading || !userId || profile?.type !== 'consumidor') return;
    void neon
      .from('orders')
      .select('id, status, pickup_id')
      .eq('buyer_user_id', userId)
      .in('status', ['reservado', 'empacado'])
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!error) setOpenOrders((data ?? []) as OpenOrder[]);
      });
  };
  useEffect(() => subscribeOrderChanged(() => { reloadOrdersRef.current(); }), []);

  useEffect(() => {
    if (!ordersReady) return;
    if (!requestedPickup || !pickupIds.split(',').includes(requestedPickup)) return;
    setSelectedPickup(requestedPickup);
    savePickupChoice(requestedPickup);
    if (hasPickupNotice) return;
    requestAnimationFrame(() => {
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [ordersReady, requestedPickup, pickupIds, hasPickupNotice]);

  const choosePickup = (id: string) => {
    setSelectedPickup(id);
    savePickupChoice(id);
    setParams(current => {
      const next = new URLSearchParams(current);
      next.set('punto', id);
      return next;
    }, { replace: true });
    requestAnimationFrame(() => {
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <CatalogStatus eyebrow="Recogido">
    {active ? <>
      <section className="container page-hero">
        <div className="eyebrow">Logística · {pickupPoints.length} puntos</div>
        <h1>Recoger en tu pueblo.</h1>
        <p className="lede">
          Iglesias, plazas comunitarias y centros donde se recoge el pedido y la
          cajita. Cada punto tiene su día y su horario. No hay delivery.
          El dibujo es aproximado: la dirección y el horario son los que cuentan.
        </p>
      </section>

      {openOrder && (
        <section className="container" style={{ marginBottom: 24 }}>
          <div className="card card-pad">
            <div className="eyebrow">Por recoger</div>
            <p style={{ margin: '8px 0 12px' }}>
              {openOrders.length > 1
                ? `Tienes ${openOrders.length} pedidos por recoger. El más reciente `
                : openOrder.status === 'empacado'
                  ? 'Tu pedido ya está empacado. '
                  : 'Tienes un pedido por recoger. '}
              {openPickup
                ? <>
                    {orderHere ? 'Se recoge aquí, en ' : 'Se recoge en '}
                    <Link to={`/mapa?punto=${openPickup.id}`} className="pickup-map-link">{openPickup.name}</Link>
                    {` · próximo recogido ${formatPickupWhen(openPickup.schedule)}`}
                  </>
                : 'El punto de recogido está en tu reserva'}
              {openOrders.length === 1 ? ` · ${labelOrderStatus(openOrder.status)}.` : '.'}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <Link to={`/checkout?reserva=${openOrder.id}`} className="btn btn-primary">
                Ver reserva
              </Link>
              {openPickup && !orderHere && (
                <button type="button" className="btn btn-ghost" onClick={() => choosePickup(openPickup.id)}>
                  Ver ese punto
                </button>
              )}
              {openOrders.length > 1 && (
                <Link to="/cuenta" className="btn btn-ghost">Ver mis reservas</Link>
              )}
            </div>
          </div>
        </section>
      )}

      {cajita && (
        <section className="container" style={{ marginBottom: 24 }}>
          <div className="card card-pad">
            <div className="eyebrow">Cajita</div>
            <p style={{ margin: '8px 0 12px' }}>
              {cajita.status === 'pausada'
                ? 'Tu cajita está pausada. '
                : 'Tienes una cajita por recoger. '}
              {cajitaPickup
                ? <>
                    {cajita.status === 'pausada'
                      ? 'El punto guardado es '
                      : cajitaHere ? 'Se recoge aquí, en ' : 'Se recoge en '}
                    <Link to={`/mapa?punto=${cajitaPickup.id}`} className="pickup-map-link">{cajitaPickup.name}</Link>
                    {cajita.status === 'reservada' ? ` · próximo recogido ${formatPickupWhen(cajitaPickup.schedule)}` : ''}
                  </>
                : 'El punto de recogido está en tu cajita'}
              {cajita.status === 'reservada' ? ` · Cajita ${labelCajitaSize(cajita.size)}.` : '.'}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <Link to="/cajita" className="btn btn-primary">
                Ver mi cajita
              </Link>
              {cajitaPickup && !cajitaHere && (
                <button type="button" className="btn btn-ghost" onClick={() => choosePickup(cajitaPickup.id)}>
                  Ver ese punto
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      <section className="container" style={{ marginBottom: 80 }}>
        <div style={{
          display: 'grid', gap: 24,
          gridTemplateColumns: 'minmax(0, 1fr)',
          alignItems: 'start',
        }}>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ position: 'relative', aspectRatio: '4 / 3', background: '#EFE7D3' }}>
              <svg width="100%" height="100%" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice"
                style={{ position: 'absolute', inset: 0 }}>
                <rect width="800" height="600" fill="#EFE7D3"/>
                <path d="M-50 200 Q 200 150 400 220 Q 600 180 880 240 L 880 400 Q 600 380 400 420 Q 200 400 -50 450 Z" fill="#D9CDB0" opacity="0.7"/>
                <path d="M-50 500 Q 240 470 480 540 Q 680 520 880 580 L 880 700 Q 600 680 360 720 Q 160 700 -50 740 Z" fill="#C8D68A" opacity="0.5"/>
                <path d="M 100 80 Q 240 240 400 380 Q 500 500 360 640" stroke="#7BA3C2" strokeWidth="6" fill="none" opacity="0.55"/>
                <path d="M 0 320 L 400 300 L 800 340" stroke="#F7F1E3" strokeWidth="14" fill="none"/>
                <path d="M 0 320 L 400 300 L 800 340" stroke="#B8623A" strokeWidth="3" fill="none" strokeDasharray="8 6" opacity="0.4"/>
                <path d="M 320 0 L 360 320 L 440 600" stroke="#F7F1E3" strokeWidth="10" fill="none"/>
                <path d="M 0 60 Q 200 70 400 50 Q 600 30 800 70 L 800 0 L 0 0 Z" fill="#B8D8E0" opacity="0.5"/>
              </svg>

              {pickupPoints.map(p => {
                const pos = pinPositions.get(p.id) ?? { x: p.mapX, y: p.mapY };
                const cx = pos.x * 800;
                const cy = pos.y * 600;
                const isActive = p.id === shownId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => choosePickup(p.id)}
                    aria-label={p.name}
                    aria-pressed={isActive}
                    style={{
                      position: 'absolute',
                      left: `${(cx / 800) * 100}%`,
                      top:  `${(cy / 600) * 100}%`,
                      transform: 'translate(-50%, -100%)',
                      width: isActive ? 48 : 44,
                      height: isActive ? 48 : 44,
                      borderRadius: 100,
                      background: '#B8623A',
                      border: '3px solid #fff',
                      boxShadow: isActive
                        ? '0 0 0 8px rgba(184,98,58,0.18), 0 4px 10px rgba(0,0,0,0.15)'
                        : '0 2px 6px rgba(0,0,0,0.15)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'width 120ms, height 120ms, box-shadow 120ms',
                      padding: 0,
                    }}
                  >
                    {Icons.pin(isActive ? 20 : 16, '#fff')}
                  </button>
                );
              })}

            </div>
            <div style={{
              padding: 14,
              display: 'flex', gap: 18, flexWrap: 'wrap',
              fontSize: 12, color: 'var(--ink-soft)',
              borderTop: '1px solid var(--line-soft)',
            }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 12, height: 12, borderRadius: 100, background: '#B8623A', display: 'inline-block' }}/>
                Punto de recogido
              </span>
            </div>
          </div>

          <div ref={detailRef} style={{ scrollMarginTop: 'var(--scroll-under-chrome)' }}>
            <div style={{ marginBottom: 16 }}>
              <div className="eyebrow">Detalle del punto</div>
              <h2 className="section-title">{active.name}</h2>
              <div style={{ fontSize: 14, color: 'var(--muted)', marginTop: 4 }}>
                {active.street} · {active.town}
              </div>
              <PickupDirectionsLink point={active} />
              <div style={{ fontSize: 14, color: 'var(--ink-soft)', marginTop: 6 }}>
                Próximo recogido: {formatPickupDate(active.schedule)}
                {pickupHours(active.schedule) ? <> · <span style={{ whiteSpace: 'nowrap' }}>{pickupHours(active.schedule)}</span></> : null}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
              {pickupMoment(active.schedule) === 'open'
                ? <span className="badge badge-organic">● Abierto hoy</span>
                : <span className="badge badge-soft" style={{ background: 'rgba(184,98,58,0.15)', color: 'var(--tierra)' }}>○ {pickupTodayLabel(active.schedule)}</span>
              }
              <span className="badge badge-soft">
                {Icons.clock(11, '#225A40')} {formatSchedule(active.schedule)}
              </span>
            </div>

            <div style={{
              display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginBottom: 20,
            }}>
              {[
                [active.town, 'pueblo'],
                [pickupMoment(active.schedule) === 'open' ? 'Abierto' : pickupMoment(active.schedule) === 'soon' ? 'Abre hoy' : 'Cerrado', 'hoy'],
                [labelPickupType(active.type), 'tipo'],
              ].map(([v, u], i) => (
                <div key={i} className="card card-pad" style={{ textAlign: 'center', padding: 12 }}>
                  <div className="serif" style={{ fontSize: 18, fontWeight: 500, color: 'var(--savia)' }}>{v}</div>
                  <div className="eyebrow">{u}</div>
                </div>
              ))}
            </div>

            {profile && profile.type !== 'consumidor' ? (
              <Link to="/cuenta" className="btn btn-primary" style={{ width: '100%' }}>
                Ir a mi panel {Icons.arrow(16, '#F7F1E3')}
              </Link>
            ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              <Link
                to={`/checkout?punto=${active.id}`}
                className="btn btn-primary"
                style={{ width: '100%' }}
                onClick={() => savePickupChoice(active.id)}
              >
                {itemCount > 0 ? 'Reservar pedido aquí' : 'Usar este punto para un pedido'}
                {Icons.arrow(16, '#F7F1E3')}
              </Link>
              {cajita ? (
                <Link to="/cajita" className="btn btn-ghost" style={{ width: '100%' }}>
                  Ver mi cajita
                </Link>
              ) : (
                <Link
                  to={`/cajita?punto=${active.id}`}
                  className="btn btn-ghost"
                  style={{ width: '100%' }}
                  onClick={() => savePickupChoice(active.id)}
                >
                  Reservar cajita aquí
                </Link>
              )}
            </div>
            )}
          </div>
        </div>
      </section>

      <section className="container" style={{ marginBottom: 80 }}>
        <h2 className="section-title" style={{ marginBottom: 16 }}>Todos los puntos de recogido</h2>
        <div style={{ display: 'grid', gap: 12 }}>
          {pickupPoints.map(p => (
            <button
              key={p.id}
              type="button"
              onClick={() => choosePickup(p.id)}
              aria-pressed={p.id === shownId}
              className="card"
              style={{
                textAlign: 'left', cursor: 'pointer', padding: 16,
                display: 'flex', alignItems: 'center', gap: 16,
                border: p.id === shownId ? '1px solid var(--savia)' : '1px solid var(--line-soft)',
              }}
            >
              <div style={{
                width: 44, height: 44, borderRadius: 12, background: 'var(--crema)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                {Icons.pin(20, '#B8623A')}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{p.name}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                  {p.town} · próximo {formatPickupDate(p.schedule)}
                  {pickupHours(p.schedule) ? <> · <span style={{ whiteSpace: 'nowrap' }}>{pickupHours(p.schedule)}</span></> : null}
                </div>
              </div>
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
                {openPickupIds.has(p.id) && <span className="badge badge-organic">Por recoger</span>}
                {cajita?.status === 'reservada' && cajita.pickup_id === p.id && <span className="badge badge-organic">Cajita</span>}
                {pickupStillToday(p.schedule) && <span className="badge badge-organic">Hoy</span>}
              </span>
            </button>
          ))}
        </div>
      </section>
    </> : null}
    </CatalogStatus>
  );
}

function spreadPins(points: { id: string; mapX: number; mapY: number }[]) {
  const placed = points.map(point => ({ id: point.id, x: point.mapX, y: point.mapY }));
  const minGap = 0.16;
  for (let pass = 0; pass < 8; pass += 1) {
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const dx = placed[j].x - placed[i].x;
        const dy = placed[j].y - placed[i].y;
        const dist = Math.hypot(dx, dy) || 0.001;
        if (dist >= minGap) continue;
        const push = (minGap - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        placed[i].x = clamp(placed[i].x - nx * push, 0.1, 0.9);
        placed[i].y = clamp(placed[i].y - ny * push, 0.16, 0.86);
        placed[j].x = clamp(placed[j].x + nx * push, 0.1, 0.9);
        placed[j].y = clamp(placed[j].y + ny * push, 0.16, 0.86);
      }
    }
  }
  return new Map(placed.map(point => [point.id, { x: point.x, y: point.y }]));
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
