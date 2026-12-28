import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { authErrorMessage, isMissingColumn, neon } from '../lib/neon';
import { useCatalog } from '../catalog/CatalogContext';
import { formatOrderDate, labelOrderStatus, orderChargeNote } from '../lib/orderStatus';
import { formatPhone } from '../lib/phone';
import { formatPickupWhen, formatSchedule } from '../lib/pickup';
import { formatQty } from '../data/products';
import { useRefreshOnVisible, useRefreshWhileVisible } from '../lib/useRefreshOnVisible';
import { announceOrderChanged, subscribeOrderChanged } from '../lib/orderSync';
import { useProfile } from '../auth/ProfileContext';

type OrderRow = {
  id: string;
  status: string;
  total: number;
  created_at: string;
  pickup_id: string;
  buyer_name: string;
  buyer_phone: string;
};

type OrderItemRow = {
  order_id: string;
  product_id: string;
  name: string;
  qty: number;
  line_total: number;
  fulfillment_status: string;
};

const PAST_PAGE = 5;

function farmStatus(order: OrderRow, orderItems: OrderItemRow[]): string {
  if (order.status === 'cancelado') return 'cancelado';
  if (orderItems.length === 0) return order.status;
  if (orderItems.every(item => item.fulfillment_status === 'recogido')) return 'recogido';
  if (orderItems.every(item => item.fulfillment_status === 'empacado' || item.fulfillment_status === 'recogido')) return 'empacado';
  return 'reservado';
}

function errorText(error: unknown, fallback: string): string {
  const message = authErrorMessage(error);
  return error && typeof error === 'object' && 'message' in error && message === error.message ? fallback : message;
}

export function SellerOrders({ farmSlug }: { farmSlug: string | null }) {
  const { getPickupById, getProductById } = useCatalog();
  const { ensureSession } = useProfile();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [items, setItems] = useState<OrderItemRow[]>([]);
  // Includes hidden harvest, which the market catalog leaves out.
  const [listings, setListings] = useState<Record<string, { unit: string; active: boolean }>>({});
  const [error, setError] = useState<string | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [pastShown, setPastShown] = useState(PAST_PAGE);
  const loadedRef = useRef(false);
  const loadId = useRef(0);
  const [updating, setUpdating] = useState<{ id: string; status: 'empacado' | 'recogido' } | null>(null);
  const updatingRef = useRef(false);
  const [updateError, setUpdateError] = useState<{ id: string; message: string } | null>(null);
  const closedRef = useRef<HTMLDivElement>(null);

  const load = async (quiet = false) => {
    if (!farmSlug) {
      setOrders([]);
      setItems([]);
      setLoadingOrders(false);
      return;
    }
    const request = ++loadId.current;
    if (!quiet) setLoadingOrders(true);
    const fail = (loadError: unknown) => {
      if (request !== loadId.current) return;
      // A failed refresh keeps the orders already on screen.
      if (!loadedRef.current) setError(errorText(loadError, 'No se pudieron cargar los pedidos.'));
      setLoadingOrders(false);
    };
    const done = () => {
      loadedRef.current = true;
      setError(null);
      setLoadingOrders(false);
    };
    const withFarmStatus = await neon
      .from('order_items')
      .select('order_id, product_id, name, qty, line_total, fulfillment_status')
      .eq('farm_slug', farmSlug);
    const itemResult = isMissingColumn(withFarmStatus.error)
      ? await neon
        .from('order_items')
        .select('order_id, product_id, name, qty, line_total')
        .eq('farm_slug', farmSlug)
      : withFarmStatus;
    if (itemResult.error) {
      fail(itemResult.error);
      return;
    }
    if (request !== loadId.current) return;
    const rawItems = (itemResult.data ?? []) as Array<Omit<OrderItemRow, 'fulfillment_status' | 'product_id'> & { product_id?: string; fulfillment_status?: string }>;
    const missingFarmStatus = Boolean(withFarmStatus.error);
    const ids = [...new Set(rawItems.map(item => item.order_id))];
    if (ids.length === 0) {
      setOrders([]);
      setItems([]);
      done();
      return;
    }
    const listingsRequest = neon.from('products').select('id, unit, active').eq('farm_slug', farmSlug).then(result => result);
    const withName = await neon
      .from('orders')
      .select('id, status, total, created_at, pickup_id, buyer_name, buyer_phone')
      .in('id', ids)
      .order('created_at', { ascending: false });
    const orderResult = isMissingColumn(withName.error)
      ? await neon
        .from('orders')
        .select('id, status, total, created_at, pickup_id')
        .in('id', ids)
        .order('created_at', { ascending: false })
      : withName;
    if (orderResult.error) {
      fail(orderResult.error);
      return;
    }
    const listingResult = await listingsRequest;
    if (request !== loadId.current) return;
    if (!listingResult.error) {
      const rows = (listingResult.data ?? []) as { id: string; unit: string; active: boolean }[];
      setListings(Object.fromEntries(rows.map(row => [row.id, { unit: row.unit, active: row.active }])));
    }
    const nextOrders = ((orderResult.data ?? []) as Array<Omit<OrderRow, 'buyer_name' | 'buyer_phone'> & { buyer_name?: string; buyer_phone?: string }>).map(order => ({
      ...order,
      buyer_name: order.buyer_name ?? '',
      buyer_phone: order.buyer_phone ?? '',
    }));
    const statusByOrder = new Map(nextOrders.map(order => [order.id, order.status]));
    setItems(rawItems.map(item => ({
      ...item,
      product_id: item.product_id ?? '',
      fulfillment_status: item.fulfillment_status
        ?? (missingFarmStatus && statusByOrder.get(item.order_id) !== 'cancelado'
          ? statusByOrder.get(item.order_id) ?? 'reservado'
          : 'reservado'),
    })));
    setOrders(nextOrders);
    done();
  };

  useEffect(() => { void load(); }, [farmSlug]);
  useRefreshOnVisible(() => { void load(true); }, Boolean(farmSlug));
  useRefreshWhileVisible(() => { void load(true); }, Boolean(farmSlug));
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => subscribeOrderChanged(() => { void loadRef.current(true); }), []);

  const advance = async (id: string, status: 'empacado' | 'recogido') => {
    if (updatingRef.current) return;
    if (status === 'recogido' && !window.confirm('¿Marcar este pedido como recogido?')) return;
    updatingRef.current = true;
    setUpdating({ id, status });
    setUpdateError(null);
    try {
      if (!(await ensureSession())) {
        setUpdateError({ id, message: 'Tu sesión terminó. Entra otra vez para actualizar el pedido.' });
        return;
      }
      const { error: rpcError } = await neon.rpc('set_order_status', { p_order_id: id, p_status: status });
      if (rpcError) {
        // The change may have been saved even if its answer was lost.
        const { data: latest } = await neon
          .from('order_items')
          .select('fulfillment_status')
          .eq('order_id', id)
          .eq('farm_slug', farmSlug ?? '');
        const statuses = ((latest ?? []) as { fulfillment_status: string }[]).map(item => item.fulfillment_status);
        const applied = statuses.length > 0 && statuses.every(current => current === status || current === 'recogido');
        if (!applied) {
          setUpdateError({ id, message: errorText(rpcError, 'No se pudo actualizar el pedido.') });
          await load(true);
          return;
        }
      }
      setItems(current => current.map(item => item.order_id === id && item.fulfillment_status !== 'recogido'
        ? { ...item, fulfillment_status: status }
        : item));
      announceOrderChanged();
      await load(true);
    } catch (err) {
      setUpdateError({ id, message: errorText(err, 'No se pudo actualizar el pedido.') });
    } finally {
      updatingRef.current = false;
      setUpdating(null);
    }
  };

  const cancelled = new Set(orders.filter(order => order.status === 'cancelado').map(order => order.id));
  const known = new Set(orders.map(order => order.id));
  const toPrepare = new Map<string, { id: string; name: string; qty: number }>();
  for (const item of items) {
    if (item.fulfillment_status !== 'reservado' || cancelled.has(item.order_id) || !known.has(item.order_id)) continue;
    const key = item.product_id || item.name;
    const entry = toPrepare.get(key) ?? { id: key, name: item.name, qty: 0 };
    entry.qty += Number(item.qty);
    toPrepare.set(key, entry);
  }
  const prepareList = [...toPrepare.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));

  // An order that closed meanwhile moves out of sight, so explain it above the list.
  const failedOrder = updateError ? orders.find(order => order.id === updateError.id) : undefined;
  const failedStatus = failedOrder ? farmStatus(failedOrder, items.filter(item => item.order_id === failedOrder.id)) : '';
  const closedNotice = failedOrder && (failedStatus === 'cancelado' || failedStatus === 'recogido')
    ? failedStatus === 'cancelado'
      ? failedOrder.buyer_name.trim()
        ? `${failedOrder.buyer_name} canceló su reserva. No hace falta prepararla.`
        : `El pedido ${failedOrder.id.slice(0, 8)} se canceló. No hace falta prepararlo.`
      : `El pedido ${failedOrder.id.slice(0, 8)} ya estaba recogido.`
    : '';
  useEffect(() => {
    if (closedNotice) closedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [closedNotice]);

  return (
    <section className="container" style={{ marginBottom: 32 }}>
      <h2 className="section-title" style={{ marginBottom: 16 }}>Pedidos</h2>
      {loadingOrders ? (
        <div className="card card-pad" style={{ color: 'var(--muted)' }}>Cargando pedidos…</div>
      ) : error ? (
        <div className="card card-pad">
          <p style={{ margin: '0 0 4px', fontWeight: 600 }}>No pudimos cargar los pedidos.</p>
          <p style={{ margin: '0 0 12px', color: 'var(--tierra)' }}>
            {error === 'No se pudieron cargar los pedidos.' ? 'Inténtalo de nuevo en un momento.' : error}
          </p>
          <button type="button" className="btn btn-primary" style={{ minHeight: 44 }} onClick={() => void load()}>
            Intentar de nuevo
          </button>
        </div>
      ) : orders.length === 0 ? (
        <div className="card card-pad" style={{ color: 'var(--muted)' }}>Aún no hay pedidos.</div>
      ) : (
        <div style={{ display: 'grid', gap: 20 }}>
          {closedNotice && (
            <div ref={closedRef} className="card card-pad" role="alert" style={{ scrollMarginTop: 'var(--scroll-under-chrome)' }}>
              <p style={{ margin: 0, color: 'var(--tierra)' }}>{closedNotice}</p>
              <button type="button" className="btn btn-ghost" style={{ marginTop: 12 }} onClick={() => setUpdateError(null)}>
                Entendido
              </button>
            </div>
          )}
          {prepareList.length > 0 && (
            <div className="card card-pad" style={{ background: 'var(--crema)' }}>
              <div className="eyebrow">Por preparar</div>
              <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gap: 6 }}>
                {prepareList.map(entry => (
                  <li key={entry.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14 }}>
                    <span style={{ minWidth: 0 }}>{entry.name}</span>
                    <strong style={{ flexShrink: 0 }}>
                      {formatQty(entry.qty, listings[entry.id]?.unit ?? getProductById(entry.id)?.unit)}
                    </strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {([
            ['Por recoger', orders.filter(order => {
              const status = farmStatus(order, items.filter(item => item.order_id === order.id));
              return status === 'reservado' || status === 'empacado';
            })],
            ['Anteriores', orders.filter(order => {
              const status = farmStatus(order, items.filter(item => item.order_id === order.id));
              return status !== 'reservado' && status !== 'empacado';
            })],
          ] as const).map(([title, group]) => group.length === 0 ? null : (
            <div key={title}>
              <div className="eyebrow" style={{ marginBottom: 10 }}>{title}</div>
              <div style={{ display: 'grid', gap: 12 }}>
          {(title === 'Anteriores' ? group.slice(0, pastShown) : group).map(order => {
            const orderItems = items.filter(item => item.order_id === order.id);
            const farmTotal = orderItems.reduce((sum, item) => sum + Number(item.line_total), 0);
            const pickup = getPickupById(order.pickup_id);
            const status = farmStatus(order, orderItems);
            return (
              <div key={order.id} className="card card-pad">
                <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
                  {order.id.slice(0, 8)} · {formatOrderDate(order.created_at, true)}
                </div>
                <div style={{ marginTop: 6 }}>${farmTotal.toFixed(2)} · {labelOrderStatus(status)}</div>
                {order.buyer_name.trim() && (
                  <div style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>
                    Reserva de {order.buyer_name}
                  </div>
                )}
                {order.buyer_phone.trim() && (
                  <a
                    href={`tel:${order.buyer_phone.replace(/[^\d+]/g, '')}`}
                    className="text-link"
                    style={{ justifyContent: 'flex-start', marginTop: 2 }}
                  >
                    {formatPhone(order.buyer_phone)}
                  </a>
                )}
                <div style={{ fontSize: 13, marginTop: 8, display: 'grid', gap: 2 }}>
                  {orderItems.map(item => {
                    const listing = listings[item.product_id];
                    const unit = listing?.unit ?? getProductById(item.product_id)?.unit;
                    return (
                      <div key={`${item.order_id}-${item.product_id}`} style={{ overflowWrap: 'anywhere' }}>
                        {farmSlug && item.product_id && listing?.active !== false
                          ? <Link to={`/finca/${farmSlug}#producto-${item.product_id}`} className="dest-link">{item.name}</Link>
                          : item.name}
                        {' · '}
                        {formatQty(Number(item.qty), unit)}
                        {` · $${Number(item.line_total).toFixed(2)}`}
                        {listing?.active === false ? ' · oculto del mercado' : ''}
                      </div>
                    );
                  })}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                  {orderChargeNote(status) && <div>{orderChargeNote(status)}</div>}
                  <div>
                    {pickup
                      ? <Link to={`/mapa?punto=${pickup.id}`} className="pickup-map-link">{pickup.name}</Link>
                      : 'Punto de recogido ya no disponible'}
                  </div>
                  <div>
                    {[
                      pickup?.street ?? '',
                      pickup?.town ?? '',
                      pickup ? formatSchedule(pickup.schedule) : '',
                      pickup && (status === 'reservado' || status === 'empacado')
                        ? `próximo recogido ${formatPickupWhen(pickup.schedule)}`
                        : '',
                    ].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {status !== 'cancelado' && status !== 'recogido' && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                    {status === 'reservado' && (
                      <button type="button" className="btn btn-ghost" disabled={Boolean(updating)} onClick={() => void advance(order.id, 'empacado')}>
                        {updating?.id === order.id && updating.status === 'empacado' ? 'Guardando…' : 'Marcar empacado'}
                      </button>
                    )}
                    {(status === 'reservado' || status === 'empacado') && (
                      <button type="button" className="btn btn-primary" disabled={Boolean(updating)} onClick={() => void advance(order.id, 'recogido')}>
                        {updating?.id === order.id && updating.status === 'recogido' ? 'Guardando…' : 'Marcar recogido'}
                      </button>
                    )}
                    {updateError?.id === order.id && (
                      <p role="alert" style={{ margin: 0, fontSize: 14, color: 'var(--tierra)', width: '100%' }}>{updateError.message}</p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
              </div>
              {title === 'Anteriores' && group.length > pastShown && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  style={{ marginTop: 12, width: '100%' }}
                  onClick={() => setPastShown(count => count + PAST_PAGE)}
                >
                  Ver más pedidos ({group.length - pastShown})
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
