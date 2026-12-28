import { Link } from 'react-router-dom';
import { effectivePrice, formatQty, freshnessNote, isDiscounted, priceUnitLabel, stepUnitPhrase, stockAvailabilityLabel, visibleFreshnessNote, type Product } from '../data/products';
import { useCatalog } from '../catalog/CatalogContext';
import { ProduceGlyph, Icons } from './primitives';
import { FreshnessBadge } from './FreshnessBadge';
import { useCart } from '../cart/CartContext';
import { useProfile } from '../auth/ProfileContext';

export function ProductCard({ product }: { product: Product }) {
  const { getFarmBySlug, getProductById } = useCatalog();
  const farm = getFarmBySlug(product.farmSlug);
  const { add, setQty, lines } = useCart();
  const { profile } = useProfile();
  const isFarmer = profile?.type === 'bonafide' || profile?.type === 'patio';
  const stock = getProductById(product.id)?.stock;
  const inCart = lines.find(line => line.productId === product.id)?.qty ?? 0;
  const soldOut = stock != null && stock <= 0;
  const atLimit = stock != null && inCart >= stock;
  const unitLabel = `/${priceUnitLabel(product.unit)}`;
  const price = effectivePrice(product);
  const discounted = isDiscounted(product);
  const discountPct = Math.round((1 - product.freshness.priceMultiplier) * 100);
  const harvestNote = visibleFreshnessNote(product);
  const productTo = `/finca/${product.farmSlug}#producto-${product.id}`;

  return (
    <article className="product-card" id={`producto-${product.id}`}>
      <Link to={productTo} className="thumb" aria-label={`Ver ${product.name}`}>
        <ProduceGlyph kind={product.kind} size={84}/>
        <span className="freshness">{freshnessNote(product.freshness.grade).toUpperCase()}</span>
        <div style={{ position: 'absolute', top: 10, right: 10 }}>
          <FreshnessBadge grade={product.freshness.grade}/>
        </div>
        {discounted && (
          <div style={{ position: 'absolute', bottom: 10, right: 10 }}>
            <span className="discount-tag">−{discountPct}%</span>
          </div>
        )}
      </Link>
      <div className="body">
        <div className="name">
          <Link to={productTo}>{product.name}</Link>
        </div>
        {product.organic && <div className="product-organic">Marcada orgánica</div>}
        {harvestNote && <div className="product-note">{harvestNote}</div>}
        <div className="farm">
          {Icons.pin(11, '#6b7a6b')}
          <span className="farm-meta">
            {farm
              ? <Link to={`/finca/${farm.slug}`}>{farm.name}</Link>
              : <span>{product.farmSlug}</span>}
          </span>
        </div>
        {stock != null && (
          <div style={{ fontSize: 12, color: soldOut || (stock != null && inCart >= stock) ? 'var(--tierra)' : 'var(--muted)', marginTop: 4 }}>
            {stockAvailabilityLabel(stock, product.unit, inCart)}
          </div>
        )}
        <div className="price-row">
          <div>
            {discounted && <span className="price-strike">${product.basePrice.toFixed(2)}</span>}
            <span className="price">${price.toFixed(2)}</span>
            <span className="unit">{unitLabel}</span>
          </div>
          {inCart === 0 && !isFarmer && (
            <button
              className="add"
              aria-label={soldOut ? `${product.name} agotado` : `Añadir ${product.name} al carrito`}
              disabled={soldOut || atLimit}
              onClick={() => add(product.id, 1)}
              style={{ opacity: soldOut || atLimit ? 0.45 : 1 }}
            >
              {Icons.plus(16, '#fff')}
            </button>
          )}
        </div>
        {inCart > 0 && (
          <div className="product-qty">
            <button
              type="button"
              className="qty-btn"
              aria-label={`Quitar ${stepUnitPhrase(product.unit)} de ${product.name}`}
              onClick={() => setQty(product.id, inCart - 1)}
            >
              {Icons.minus(16, '#225A40')}
            </button>
            <span className="qty-value" aria-live="polite">{formatQty(inCart, product.unit)}</span>
            <button
              type="button"
              className="qty-btn"
              aria-label={`Añadir ${stepUnitPhrase(product.unit)} de ${product.name}`}
              disabled={atLimit}
              onClick={() => add(product.id, 1)}
              style={{ opacity: atLimit ? 0.45 : 1 }}
            >
              {Icons.plus(16, '#225A40')}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
