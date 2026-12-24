import { useEffect, useState } from 'react';
import { neon } from '../lib/neon';
import { useCatalog } from '../catalog/CatalogContext';
import { labelOrderStatus } from '../lib/orderStatus';

type OrderRow = {
  id: string;
  status: string;
  total: number;
  created_at: string;
  pickup_id: string;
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

  const load = async () => {
    if (!farmSlug) {
      setOrders([]);
      setItems([]);
      return;
    }
    const { data: itemRows, error: itemError } = await neon
      .from('order_items')
      .select('order_id, name, qty, line_total')
      .eq('farm_slug', farmSlug);
    if (itemError) {
      setError(itemError.message);
      return;
    }
    const nextItems = (itemRows ?? []) as OrderItemRow[];
    const ids = [...new Set(nextItems.map(item => item.order_id))];
    if (ids.length === 0) {
      setOrders([]);
      setItems([]);
      return;
    }
    const { data, error: orderError } = await neon
      .from('orders')
      .select('id, status, total, created_at, pickup_id')
      .in('id', ids)
      .order('created_at', { ascending: false });
    if (orderError) setError(orderError.message);
    else {
      setItems(nextItems);
      setOrders((data ?? []) as OrderRow[]);
      setError(null);
    }
  };

  useEffect(() => { void load(); }, [farmSlug]);

  const advance = async (id: string, status: 'empacado' | 'recogido') => {
    const { error: rpcError } = await neon.rpc('set_order_status', { p_order_id: id, p_status: status });
    if (rpcError) setError(rpcError.message);
    else await load();
  };

  return (
    <section className="container" style={{ marginBottom: 32 }}>
      <h2 className="section-title" style={{ marginBottom: 16 }}>Pedidos</h2>
      {error && <p style={{ color: 'var(--tierra)' }}>{error}</p>}
      {orders.length === 0 ? (
        <div className="card card-pad" style={{ color: 'var(--muted)' }}>Aún no hay pedidos.</div>
      ) : (
        <div style={{ display: 'grid', gap: 20 }}>
          {([
            ['Por entregar', orders.filter(order => order.status === 'reservado' || order.status === 'empacado')],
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
                  {order.id.slice(0, 8)} · {new Date(order.created_at).toLocaleDateString('es-PR', { day: 'numeric', month: 'short' })}
                </div>
                <div style={{ marginTop: 6 }}>${farmTotal.toFixed(2)} · {labelOrderStatus(order.status)}</div>
                <div style={{ fontSize: 13, marginTop: 8 }}>
                  {orderItems.map(item => `${item.name} × ${item.qty}`).join(' · ')}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                  Pago pendiente · {pickup?.name ?? order.pickup_id}
                  {pickup ? ` · ${pickup.schedule}` : ''}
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
