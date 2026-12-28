import { useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Icons, ProduceGlyph } from '../components/primitives';
import { ProductCard } from '../components/ProductCard';
import { FarmerShopNote } from '../components/FarmerShopNote';
import { useCatalog } from '../catalog/CatalogContext';
import { useCart } from '../cart/CartContext';
import { unitDisplay } from '../data/products';
import { CatalogStatus } from '../components/CatalogStatus';
import { marketReturnHref } from '../lib/marketReturn';
import { useAnchorScroll, wasRestored } from '../lib/pageScroll';

function stripColor(product: { stock: number }, inCart: number): string {
  if (product.stock <= 0 || inCart >= product.stock) return 'var(--tierra)';
  return 'var(--cosecha)';
}

function stripStock(product: { stock: number; unit: string }, inCart: number): string {
  if (product.stock <= 0) return 'Agotado';
  if (inCart <= 0) return `${product.stock} ${unitDisplay(product.unit, product.stock)}`;
  const remaining = Math.max(0, product.stock - inCart);
  if (remaining === 0) return 'Todo en el carrito';
  return `${inCart} en el carrito`;
}

export function FincaPage() {
  const { slug } = useParams();
  const { hash } = useLocation();
  const { getFarmBySlug, getProductsByFarm, getProductById, loading, error } = useCatalog();
  const { lines } = useCart();
  const farm = slug ? getFarmBySlug(slug) : undefined;
  const requestedId = hash.startsWith('#producto-') ? hash.slice('#producto-'.length) : '';
  // A shared or old link may point to harvest that is hidden, sold out of the catalog, or from another farm.
  const missingProduct = Boolean(farm && !loading && !error && requestedId && !getProductsByFarm(farm.slug).some(p => p.id === requestedId));
  const elsewhere = missingProduct ? getProductById(requestedId) : undefined;

  useAnchorScroll(!loading && !error);
  const { key } = useLocation();
  useEffect(() => {
    if (!missingProduct || wasRestored(key)) return;
    document.getElementById('comprar')?.scrollIntoView({ block: 'start' });
  }, [missingProduct, key, hash]);

  if (loading || error) {
    return <CatalogStatus eyebrow="Finca"><span /></CatalogStatus>;
  }

  if (!farm) {
    return (
      <section className="container page-hero">
        <div className="eyebrow">404 · Finca no encontrada</div>
        <h1>Esa finca no está en nuestro catálogo.</h1>
        <p className="lede">
          Revisa el enlace o vuelve al mercado para ver todas las fincas activas.
        </p>
        <Link to="/mercado" className="btn btn-primary" style={{ marginTop: 16 }}>
          Volver al mercado
        </Link>
      </section>
    );
  }

  const products = [...getProductsByFarm(farm.slug)].sort((a, b) => {
    const available = Number(b.stock > 0) - Number(a.stock > 0);
    return available || a.name.localeCompare(b.name, 'es');
  });

  return (
    <>
      {/* hero */}
      <section style={{
        background: 'linear-gradient(180deg, #F4E8D8 0%, var(--hueso) 100%)',
        padding: '32px 0 0',
      }}>
        <div className="container">
          <Link to={marketReturnHref()} style={{ fontSize: 13, color: 'var(--savia)', display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44 }}>
            <svg width="14" height="14" viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round"/></svg>
            Volver al mercado
          </Link>

          <div style={{
            display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 24, marginTop: 24,
            alignItems: 'end',
          }}>
            <div>
              <div className="eyebrow">{farm.barrio.trim() ? `${farm.region} · ${farm.barrio}` : farm.region}</div>
              <h1 className="serif" style={{
                fontSize: 'clamp(36px, 5vw, 56px)',
                fontWeight: 500,
                lineHeight: 1.05,
                margin: '8px 0 12px',
                color: 'var(--ink)',
                letterSpacing: '-0.02em',
              }}>{farm.name}</h1>
              {farm.organic && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 14, color: 'var(--ink-soft)' }}>
                    {Icons.leaf(14, '#4C9D2F')} Marcada orgánica
                  </div>
                  <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                    La finca se marca así. Esta versión no consulta un certificado.
                  </p>
                </div>
              )}
              <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
                {farm.tier === 'bonafide'
                  ? <span className="badge badge-bonafide">Bonafide · cuenta revisada</span>
                  : <span className="badge" style={{ background: '#FAEBC2', color: '#5a4a2a' }}>Cosecha de Patio</span>
                }
                {farm.since > 0 && <span className="badge badge-soft">Cultivando desde {farm.since}</span>}
                {farm.since > 0 && farm.generation > 0 && <span className="badge badge-soft">{farm.generation}ª generación</span>}
              </div>
            </div>
          </div>

          {/* landscape illustration */}
          <div style={{
            marginTop: 32, height: 200, borderRadius: 16, overflow: 'hidden',
            position: 'relative', background: '#F4E8D8',
          }}>
            <svg viewBox="0 0 1200 280" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', inset: 0 }}>
              <defs>
                <linearGradient id="finca-sky" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor="#E8A33D" stopOpacity="0.25"/>
                  <stop offset="1" stopColor="#B8623A" stopOpacity="0.1"/>
                </linearGradient>
              </defs>
              <rect width="1200" height="280" fill="url(#finca-sky)"/>
              <path d="M0 200 Q 200 150 380 175 Q 540 140 720 180 Q 900 145 1200 175 L 1200 280 L 0 280 Z" fill="#225A40" opacity="0.55"/>
              <path d="M0 230 Q 240 210 460 220 Q 700 200 920 225 Q 1060 218 1200 230 L 1200 280 L 0 280 Z" fill="#17402d" opacity="0.85"/>
            </svg>
          </div>
        </div>
      </section>

      {/* farmer card + stats */}
      <section className="container" style={{ marginTop: 32 }}>
        <div style={{
          display: 'grid', gap: 20,
          gridTemplateColumns: '1fr',
        }}>
          <div className="card card-pad" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{
              width: 64, height: 64, borderRadius: 100, background: '#E4B892',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              <svg width="38" height="38" viewBox="0 0 40 40">
                <ellipse cx="20" cy="16" rx="8" ry="9" fill="#6B3E1E"/>
                <path d="M4 40 Q 20 22 36 40 Z" fill="#6B3E1E"/>
                <path d="M8 14 Q 20 4 32 14" stroke="#4C9D2F" strokeWidth="2" fill="none" strokeLinecap="round"/>
              </svg>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 600 }}>{farm.farmer}</div>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>{farm.bio}</div>
            </div>
          </div>

          <div className="farm-stats">
            <div className="card card-pad farm-stat">
              <div className="serif farm-stat-value">{farm.cuerdas}</div>
              <div className="eyebrow farm-stat-label">{farm.cuerdas === 1 ? 'cuerda' : 'cuerdas'}</div>
            </div>
            <Link to={{ hash: '#comprar' }} className="card card-pad farm-stat farm-stat-link">
              <div className="serif farm-stat-value">{products.length}</div>
              <div className="eyebrow farm-stat-label">{products.length === 1 ? 'producto' : 'productos'}</div>
            </Link>
            <Link to={{ hash: '#comprar' }} className="card card-pad farm-stat farm-stat-link">
              <div className="serif farm-stat-value">{products.filter(product => product.stock > 0).length}</div>
              <div className="eyebrow farm-stat-label">
                {products.filter(product => product.stock > 0).length === 1 ? 'disponible' : 'disponibles'}
              </div>
            </Link>
          </div>
        </div>
      </section>

      {farm.story.trim() && (
        <section className="container" style={{ marginTop: 32 }}>
          <div className="card card-pad" style={{ padding: 24 }}>
            <div className="eyebrow">Cuaderno de campo</div>
            <p className="serif" style={{
              fontSize: 'clamp(18px, 2vw, 22px)',
              lineHeight: 1.5,
              margin: '8px 0 0',
              color: 'var(--ink-soft)',
              fontWeight: 400,
            }}>
              {farm.story}
            </p>
          </div>
        </section>
      )}

      {/* in harvest strip */}
      <section className="container" style={{ marginTop: 32 }}>
        <div className="eyebrow" style={{ marginBottom: 12 }}>En el mercado ahora</div>
        {products.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--muted)' }}>Esta finca aún no tiene producto publicado.</p>
        ) : (
          <div className="noscroll" style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 4 }}>
            {products.map(product => (
              <Link
                key={product.id}
                to={{ hash: `#producto-${product.id}` }}
                className="card"
                style={{ flexShrink: 0, width: 120, padding: 12, color: 'inherit', textDecoration: 'none' }}
              >
                <ProduceGlyph kind={product.kind} size={64}/>
                <div style={{ fontSize: 13, fontWeight: 600, marginTop: 8 }}>{product.name}</div>
                <div style={{
                  fontSize: 11,
                  fontWeight: 500,
                  color: stripColor(product, lines.find(line => line.productId === product.id)?.qty ?? 0),
                  marginTop: 2,
                }}>
                  {stripStock(product, lines.find(line => line.productId === product.id)?.qty ?? 0)}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* products from this farm */}
      <section id="comprar" className="container farm-buy" style={{ marginTop: 48 }}>
        <h2 className="section-title" style={{ marginBottom: 16 }}>
          Comprar de {farm.name}
        </h2>
        {missingProduct && (
          <div className="card card-pad" role="status" style={{ marginBottom: 16 }}>
            <p style={{ margin: 0 }}>Ese producto ya no está en el mercado de esta finca.</p>
            {elsewhere && (
              <Link
                to={`/finca/${elsewhere.farmSlug}#producto-${elsewhere.id}`}
                className="btn btn-ghost"
                style={{ marginTop: 12 }}
              >
                Verlo en {getFarmBySlug(elsewhere.farmSlug)?.name ?? 'otra finca'}
              </Link>
            )}
          </div>
        )}
        <FarmerShopNote farmSlug={farm.slug} />
        {products.length === 0 ? (
          <div className="card card-pad" style={{ color: 'var(--muted)', textAlign: 'center' }}>
            Esta finca aún no tiene producto activo en el mercado.
          </div>
        ) : (
          <div className="product-grid">
            {products.map(p => <ProductCard key={p.id} product={p}/>)}
          </div>
        )}
      </section>
    </>
  );
}
