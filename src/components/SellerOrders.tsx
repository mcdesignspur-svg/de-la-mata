import { useEffect, useState } from 'react';
import { neon } from '../lib/neon';
import { useCatalog } from '../catalog/CatalogContext';

type OrderRow = {
  id: string;
  status: string;
  total: number;
  created_at: string;
  pickup_id: string;
};

export function SellerOrders({ farmSlug }: { farmSlug: string | null }) {
  const { getPickupById } = useCatalog();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!farmSlug) {
      setOrders([]);
      return;
    }
    const { data: items, error: itemError } = await neon
      .from('order_items')
      .select('order_id')
      .eq('farm_slug', farmSlug);
    if (itemError) {
      setError(itemError.message);
      return;
    }
    const ids = [...new Set((items ?? []).map(item => item.order_id as string))];
    if (ids.length === 0) {
      setOrders([]);
      return;
    }
    const { data, error: orderError } = await neon
      .from('orders')
      .select('id, status, total, created_at, pickup_id')
      .in('id', ids)
      .order('created_at', { ascending: false });
    if (orderError) setError(orderError.message);
    else setOrders((data ?? []) as OrderRow[]);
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
        <div style={{ display: 'grid', gap: 12 }}>
          {orders.map(order => (
            <div key={order.id} className="card card-pad">
              <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{order.id.slice(0, 8)}</div>
              <div style={{ marginTop: 6 }}>${Number(order.total).toFixed(2)} · {order.status}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                Pago pendiente · {getPickupById(order.pickup_id)?.name ?? order.pickup_id}
              </div>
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
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
