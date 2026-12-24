import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icons } from '../../components/primitives';
import type { ConsumidorProfile } from '../../auth/ProfileContext';
import { useCart } from '../../cart/CartContext';
import { effectivePrice } from '../../data/products';
import { useCatalog } from '../../catalog/CatalogContext';
import { neon } from '../../lib/neon';

type OrderRow = {
  id: string;
  status: string;
  total: number;
  created_at: string;
};

export function ConsumidorDashboard({ profile }: { profile: ConsumidorProfile }) {
  const { lines, subtotal, itemCount } = useCart();
  const { getPickupById, getProductById, getFarmBySlug, farms } = useCatalog();
  const pickup = getPickupById(profile.pickupId);
  const [orders, setOrders] = useState<OrderRow[]>([]);

  useEffect(() => {
    void neon
      .from('orders')
      .select('id, status, total, created_at')
      .eq('buyer_user_id', profile.userId)
      .order('created_at', { ascending: false })
      .then(({ data }) => setOrders((data ?? []) as OrderRow[]));
  }, [profile.userId]);

  const cartProducts = lines
    .map(l => ({ line: l, product: getProductById(l.productId) }))
    .filter((x): x is { line: typeof lines[number]; product: NonNullable<ReturnType<typeof getProductById>> } => Boolean(x.product));

  return (
    <>
      <section className="container page-hero">
        <div className="eyebrow">Mi cuenta</div>
        <h1 style={{ marginBottom: 8 }}>
          Hola, {profile.name.split(' ')[0]}.
        </h1>
        <p className="lede" style={{ margin: 0 }}>
          {profile.town} · {profile.householdSize} persona{profile.householdSize === 1 ? '' : 's'} en el hogar
        </p>
      </section>

      {profile.cajitaInterested && (
        <section className="container" style={{ marginBottom: 32 }}>
          <div className="card card-pad">
            <div className="eyebrow">Cajita Local</div>
            <p style={{ margin: '8px 0 12px' }}>Tienes interés en la cajita semanal. La reserva se guarda sin cobro.</p>
            <Link to="/cajita" className="btn btn-primary">Reservar cajita</Link>
          </div>
        </section>
      )}

      {itemCount > 0 && (
        <section className="container" style={{ marginBottom: 32 }}>
          <h2 className="section-title" style={{ marginBottom: 16 }}>Tu carrito</h2>
          <div className="card card-pad" style={{ padding: 16 }}>
            <div style={{ display: 'grid', gap: 12 }}>
              {cartProducts.slice(0, 3).map(({ line, product }) => {
                const farm = getFarmBySlug(product.farmSlug);
                return (
                  <div key={line.productId} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{product.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        {farm?.name ?? product.farmSlug} · ×{line.qty}
                      </div>
                    </div>
                    <div className="serif" style={{ fontSize: 15, fontWeight: 500, color: 'var(--savia)' }}>
                      ${(effectivePrice(product) * line.qty).toFixed(2)}
                    </div>
                  </div>
                );
              })}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--line-soft)' }}>
              <div className="serif" style={{ fontSize: 24, fontWeight: 500, color: 'var(--savia)' }}>
                ${subtotal.toFixed(2)}
              </div>
              <Link to="/checkout" className="btn btn-primary">
                Reservar {Icons.arrow(16, '#F7F1E3')}
              </Link>
            </div>
          </div>
        </section>
      )}

      <section className="container" style={{ marginBottom: 32 }}>
        <h2 className="section-title" style={{ marginBottom: 16 }}>Mi punto de recogido</h2>
        <div className="card card-pad" style={{ padding: 16 }}>
          <div style={{ fontSize: 15, fontWeight: 600 }}>{pickup?.name ?? 'Sin punto elegido'}</div>
          {pickup && (
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
              {pickup.street} · {pickup.town} · {pickup.schedule}
            </div>
          )}
        </div>
      </section>

      <section className="container" style={{ marginBottom: 32 }}>
        <h2 className="section-title" style={{ marginBottom: 16 }}>Mis reservas</h2>
        {orders.length === 0 ? (
          <div className="card card-pad" style={{ color: 'var(--muted)' }}>
            Aún no tienes reservas. Visita el mercado para comenzar.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {orders.map(order => (
              <div key={order.id} className="card card-pad" style={{ padding: 14 }}>
                <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{order.id.slice(0, 8)}</div>
                <div style={{ marginTop: 4 }}>${Number(order.total).toFixed(2)} · {order.status}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>Pago pendiente</div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="container" style={{ marginBottom: 80 }}>
        <h2 className="section-title" style={{ marginBottom: 16 }}>Fincas en el mercado</h2>
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
          {farms.slice(0, 3).map(f => (
            <Link key={f.slug} to={`/finca/${f.slug}`} className="card card-pad" style={{ display: 'block', padding: 16 }}>
              <div className="eyebrow">{f.region}</div>
              <div className="serif" style={{ fontSize: 18, fontWeight: 500, margin: '4px 0 2px' }}>{f.name}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>{f.farmer}</div>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
