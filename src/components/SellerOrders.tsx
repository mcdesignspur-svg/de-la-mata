import { useEffect, useState } from 'react';
import { neon } from '../lib/neon';
import { useCatalog } from '../catalog/CatalogContext';
import { formatOrderDate, labelOrderStatus } from '../lib/orderStatus';
import { formatPickupWhen } from '../lib/pickup';

type OrderRow = {
  id: string;
  status: string;
  total: number;
  created_at: string;
  pickup_id: string;
  buyer_name: string;
};

type OrderItemRow = {
  order_id: string;
  name: string;
  qty: number;
  line_total: number;
};

export function SellerOrders({ farmSlug }: { farmSlug: string | null }) {
  const { getPickupById } = useCatalog();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [items, setItems] = useState<OrderItemRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(true);

  const load = async () => {
    if (!farmSlug) {
      setOrders([]);
      setItems([]);
      setLoadingOrders(false);
      return;
    }
    setLoadingOrders(true);
    const { data: itemRows, error: itemError } = await neon
      .from('order_items')
      .select('order_id, name, qty, line_total')
      .eq('farm_slug', farmSlug);
    if (itemError) {
      setError('No se pudieron cargar los pedidos.');
      setLoadingOrders(false);
      return;
    }
    const nextItems = (itemRows ?? []) as OrderItemRow[];
    const ids = [...new Set(nextItems.map(item => item.order_id))];
    if (ids.length === 0) {
      setOrders([]);
      setItems([]);
      setLoadingOrders(false);
      return;
    }
    const withName = await neon
      .from('orders')
      .select('id, status, total, created_at, pickup_id, buyer_name')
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
      setItems(nextItems);
      setOrders(((orderResult.data ?? []) as Array<Omit<OrderRow, 'buyer_name'> & { buyer_name?: string }>).map(order => ({
        ...order,
        buyer_name: order.buyer_name ?? '',
      })));
      setError(null);
    }
    setLoadingOrders(false);
  };

  useEffect(() => { void load(); }, [farmSlug]);

  const advance = async (id: string, status: 'empacado' | 'recogido') => {
    if (status === 'recogido' && !window.confirm('¿Marcar este pedido como recogido?')) return;
    const { error: rpcError } = await neon.rpc('set_order_status', { p_order_id: id, p_status: status });
    if (rpcError) setError('No se pudo actualizar el pedido.');
    else await load();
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
            ['Por recoger', orders.filter(order => order.status === 'reservado' || order.status === 'empacado')],
            ['Anteriores', orders.filter(order => order.status !== 'reservado' && order.status !== 'empacado')],
          ] as const).map(([title, group]) => group.length === 0 ? null : (
            <div key={title}>
              <div className="eyebrow" style={{ marginBottom: 10 }}>{title}</div>
              <div style={{ display: 'grid', gap: 12 }}>
          {group.map(order => {
            const orderItems = items.filter(item => item.order_id === order.id);
            const farmTotal = orderItems.reduce((sum, item) => sum + Number(item.line_total), 0);
            const pickup = getPickupById(order.pickup_id);
            return (
              <div key={order.id} className="card card-pad">
                <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
                  {order.id.slice(0, 8)} · {formatOrderDate(order.created_at)}
                </div>
                <div style={{ marginTop: 6 }}>${farmTotal.toFixed(2)} · {labelOrderStatus(order.status)}</div>
                {order.buyer_name.trim() && (
                  <div style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>
                    Reserva de {order.buyer_name}
                  </div>
                )}
                <div style={{ fontSize: 13, marginTop: 8 }}>
                  {orderItems.map(item => `${item.name} × ${item.qty}`).join(' · ')}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                  Pago pendiente · {pickup?.name ?? order.pickup_id}
                  {pickup ? ` · ${pickup.schedule}` : ''}
                  {pickup && (order.status === 'reservado' || order.status === 'empacado')
                    ? ` · próximo recogido ${formatPickupWhen(pickup.schedule)}`
                    : ''}
                </div>
                {order.status !== 'cancelado' && order.status !== 'recogido' && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                    {order.status === 'reservado' && (
                      <button type="button" className="btn btn-ghost" onClick={() => void advance(order.id, 'empacado')}>
                        Marcar empacado
                      </button>
                    )}
                    {(order.status === 'reservado' || order.status === 'empacado') && (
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
