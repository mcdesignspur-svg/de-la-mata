import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { neon } from '../lib/neon';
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

function farmStatus(order: OrderRow, orderItems: OrderItemRow[]): string {
  if (order.status === 'cancelado') return 'cancelado';
  if (orderItems.length === 0) return order.status;
  if (orderItems.every(item => item.fulfillment_status === 'recogido')) return 'recogido';
  if (orderItems.every(item => item.fulfillment_status === 'empacado' || item.fulfillment_status === 'recogido')) return 'empacado';
  return 'reservado';
}

export function SellerOrders({ farmSlug }: { farmSlug: string | null }) {
  const { getPickupById, getProductById } = useCatalog();
  const { ensureSession } = useProfile();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [items, setItems] = useState<OrderItemRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(true);

  const load = async (quiet = false) => {
    if (!farmSlug) {
      setOrders([]);
      setItems([]);
      setLoadingOrders(false);
      return;
    }
    if (!quiet) setLoadingOrders(true);
    const withFarmStatus = await neon
      .from('order_items')
      .select('order_id, product_id, name, qty, line_total, fulfillment_status')
      .eq('farm_slug', farmSlug);
    const itemResult = withFarmStatus.error
      ? await neon
        .from('order_items')
        .select('order_id, product_id, name, qty, line_total')
        .eq('farm_slug', farmSlug)
      : withFarmStatus;
    if (itemResult.error) {
      setError('No se pudieron cargar los pedidos.');
      setLoadingOrders(false);
      return;
    }
    const rawItems = (itemResult.data ?? []) as Array<Omit<OrderItemRow, 'fulfillment_status' | 'product_id'> & { product_id?: string; fulfillment_status?: string }>;
    const missingFarmStatus = Boolean(withFarmStatus.error);
    const ids = [...new Set(rawItems.map(item => item.order_id))];
    if (ids.length === 0) {
      setOrders([]);
      setItems([]);
      setLoadingOrders(false);
      return;
    }
    const withName = await neon
      .from('orders')
      .select('id, status, total, created_at, pickup_id, buyer_name, buyer_phone')
      .in('id', ids)
      .order('created_at', { ascending: false });
    const orderResult = withName.error
      ? await neon
        .from('orders')
        .select('id, status, total, created_at, pickup_id')
        .in('id', ids)
        .order('created_at', { ascending: false })
      : withName;
    if (orderResult.error) setError('No se pudieron cargar los pedidos.');
    else {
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
      setError(null);
    }
    setLoadingOrders(false);
  };

  useEffect(() => { void load(); }, [farmSlug]);
  useRefreshOnVisible(() => { void load(true); }, Boolean(farmSlug));
  useRefreshWhileVisible(() => { void load(true); }, Boolean(farmSlug));
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => subscribeOrderChanged(() => { void loadRef.current(true); }), []);

  const advance = async (id: string, status: 'empacado' | 'recogido') => {
    if (status === 'recogido' && !window.confirm('¿Marcar este pedido como recogido?')) return;
    if (!(await ensureSession())) {
      setError('Tu sesión terminó. Entra otra vez para actualizar el pedido.');
      return;
    }
    const { error: rpcError } = await neon.rpc('set_order_status', { p_order_id: id, p_status: status });
    if (rpcError) setError('No se pudo actualizar el pedido.');
    else {
      announceOrderChanged();
      await load();
    }
  };

  return (
    <section className="container" style={{ marginBottom: 32 }}>
      <h2 className="section-title" style={{ marginBottom: 16 }}>Pedidos</h2>
      {error && <p style={{ color: 'var(--tierra)' }}>{error}</p>}
      {loadingOrders ? (
        <div className="card card-pad" style={{ color: 'var(--muted)' }}>Cargando pedidos…</div>
      ) : orders.length === 0 ? (
        <div className="card card-pad" style={{ color: 'var(--muted)' }}>Aún no hay pedidos.</div>
      ) : (
        <div style={{ display: 'grid', gap: 20 }}>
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
          {group.map(order => {
            const orderItems = items.filter(item => item.order_id === order.id);
            const farmTotal = orderItems.reduce((sum, item) => sum + Number(item.line_total), 0);
            const pickup = getPickupById(order.pickup_id);
            const status = farmStatus(order, orderItems);
            return (
              <div key={order.id} className="card card-pad">
                <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
                  {order.id.slice(0, 8)} · {formatOrderDate(order.created_at)}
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
                  {orderItems.map(item => (
                    <div key={`${item.order_id}-${item.product_id}`}>
                      {farmSlug && item.product_id
                        ? <Link to={`/finca/${farmSlug}#producto-${item.product_id}`} className="dest-link">{item.name}</Link>
                        : item.name}
                      {' · '}
                      {formatQty(Number(item.qty), getProductById(item.product_id)?.unit)}
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                  {orderChargeNote(status) && <div>{orderChargeNote(status)}</div>}
                  <div>
                    {pickup
                      ? <Link to={`/mapa?punto=${pickup.id}`} className="pickup-map-link">{pickup.name}</Link>
                      : order.pickup_id}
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
                      <button type="button" className="btn btn-ghost" onClick={() => void advance(order.id, 'empacado')}>
                        Marcar empacado
                      </button>
                    )}
                    {(status === 'reservado' || status === 'empacado') && (
                      <button type="button" className="btn btn-primary" onClick={() => void advance(order.id, 'recogido')}>
                        Marcar recogido
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
