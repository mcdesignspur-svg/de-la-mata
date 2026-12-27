import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icons, ProduceGlyph } from '../components/primitives';
import { useCart } from '../cart/CartContext';
import { cartCountLabel, effectivePrice, formatQty, isDiscounted, priceUnitLabel, stepUnitPhrase, visibleFreshnessNote } from '../data/products';
import { FreshnessBadge } from '../components/FreshnessBadge';
import { useCatalog } from '../catalog/CatalogContext';
import { CatalogStatus } from '../components/CatalogStatus';
import { useProfile } from '../auth/ProfileContext';
import { neon } from '../lib/neon';
import { loginHref, withReturnTo } from '../lib/returnTo';
import { formatPickupWhen, formatSchedule, pickupTodayLabel, readPickupChoice, savePickupChoice } from '../lib/pickup';
import { PickupDirectionsLink } from '../components/PickupDirectionsLink';
import { isValidPhone, PHONE_HINT } from '../lib/phone';

export function CheckoutPage() {
  const { lines, setQty, remove, subtotal, clear } = useCart();
  const { getProductById, getFarmBySlug, pickupPoints, reload } = useCatalog();
  const { profile, userId, loading: sessionLoading, saveProfile } = useProfile();
  const [params, setParams] = useSearchParams();
  const requestedPickup = params.get('punto') ?? '';
  const requestedTip = Number(params.get('aporte') ?? '0');
  const tip = [0, 2, 5, 10].includes(requestedTip) ? requestedTip : 0;
  const [confirmedId, setConfirmedId] = useState<string | null>(null);
  const [confirmedItems, setConfirmedItems] = useState<{ id: string; name: string; farmSlug: string; qtyLabel: string }[]>([]);
  const [confirmedTip, setConfirmedTip] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState('');
  const needsPhone = profile?.type === 'consumidor' && !isValidPhone(profile.phone);

  const lineItems = useMemo(() => {
    return lines
      .map(l => ({ line: l, product: getProductById(l.productId) }))
      .filter((x): x is { line: typeof lines[number]; product: NonNullable<ReturnType<typeof getProductById>> } => Boolean(x.product));
  }, [lines, getProductById]);

  const profilePickup = profile?.type === 'consumidor' && pickupPoints.some(point => point.id === profile.pickupId) ? profile.pickupId : '';
  const pickupFromQuery = pickupPoints.some(point => point.id === requestedPickup) ? requestedPickup : '';
  const storedPickup = pickupPoints.some(point => point.id === readPickupChoice()) ? readPickupChoice() : '';
  const selectedPickup = pickupFromQuery || storedPickup || profilePickup || '';
  const checkoutQuery = new URLSearchParams();
  if (selectedPickup) checkoutQuery.set('punto', selectedPickup);
  if (tip > 0) checkoutQuery.set('aporte', String(tip));
  const checkoutReturn = checkoutQuery.toString() ? `/checkout?${checkoutQuery}` : '/checkout';
  const setCheckoutChoice = (next: { punto?: string; aporte?: number }) => {
    const query = new URLSearchParams();
    const punto = next.punto ?? selectedPickup;
    const aporte = next.aporte ?? tip;
    if (punto) {
      query.set('punto', punto);
      savePickupChoice(punto);
    }
    if (aporte > 0) query.set('aporte', String(aporte));
    setParams(query, { replace: true });
  };

  useEffect(() => {
    if (pickupFromQuery) savePickupChoice(pickupFromQuery);
  }, [pickupFromQuery]);

  const total = subtotal + tip;
  const pickupPoint = pickupPoints.find(p => p.id === selectedPickup);

  useEffect(() => {
    if (confirmedId) window.scrollTo({ top: 0 });
  }, [confirmedId]);

  useEffect(() => {
    if (!confirmedId && lineItems.length === 0) window.scrollTo({ top: 0 });
  }, [confirmedId, lineItems.length]);

  useEffect(() => {
    if (profile?.type === 'consumidor' && profile.phone.trim() && !isValidPhone(profile.phone)) {
      setPhone(current => current || profile.phone);
    }
  }, [profile]);

  const reserve = async () => {
    setBusy(true);
    setError(null);
    if (!selectedPickup) {
      setBusy(false);
      setError('Escoge un punto de recogido.');
      return;
    }
    if (profile?.type === 'consumidor' && !isValidPhone(profile.phone)) {
      if (!isValidPhone(phone)) {
        setBusy(false);
        setError(PHONE_HINT);
        return;
      }
      try {
        await saveProfile({
          type: 'consumidor',
          name: profile.name,
          email: profile.email,
          phone: phone.trim(),
          town: profile.town,
          householdSize: profile.householdSize,
          pickupId: profile.pickupId,
          cajitaInterested: profile.cajitaInterested,
        });
      } catch (err) {
        setBusy(false);
        setError(err instanceof Error ? err.message : 'No se pudo guardar el teléfono.');
        return;
      }
    }
    const { data, error: rpcError } = await neon.rpc('place_order', {
      p_pickup_id: selectedPickup,
      p_tip: tip,
      p_items: lineItems.map(({ line }) => ({ productId: line.productId, qty: line.qty })),
    });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message.replace(/\s+\.$/, '.'));
      return;
    }
    setConfirmedItems(lineItems.map(({ line, product }) => ({
      id: product.id,
      name: product.name,
      farmSlug: product.farmSlug,
      qtyLabel: formatQty(line.qty, product.unit),
    })));
    setConfirmedTip(tip);
    setConfirmedId(typeof data === 'string' ? data : String(data));
    clear();
    await reload();
  };

  return (
    <CatalogStatus eyebrow="Reservar">
      {confirmedId ? (
        <section className="container page-hero" style={{ maxWidth: 640 }}>
          <div className="eyebrow" style={{ color: 'var(--cosecha-deep)' }}>Reserva guardada</div>
          <h1>Tu pedido quedó reservado.</h1>
          <p className="lede">
            Reserva {confirmedId.slice(0, 8)}. Recoges en{' '}
            {pickupPoint
              ? <Link to={`/mapa?punto=${pickupPoint.id}`} className="pickup-map-link">{pickupPoint.name}</Link>
              : 'el punto elegido'}
            {pickupPoint ? ` · ${pickupPoint.street} · ${formatSchedule(pickupPoint.schedule)} · ${pickupTodayLabel(pickupPoint.schedule)}` : ''}.
            {pickupPoint ? ` Próximo recogido: ${formatPickupWhen(pickupPoint.schedule)}. ` : ' '}
            El cobro todavía no se hace en la app. El estado queda en tu cuenta.
          </p>
          {pickupPoint && <PickupDirectionsLink point={pickupPoint} />}
          {confirmedItems.length > 0 && (
            <div style={{ marginTop: 12, display: 'grid', gap: 2 }}>
              {confirmedItems.map(item => (
                <div key={item.id} style={{ color: 'var(--ink-soft)' }}>
                  <Link to={`/finca/${item.farmSlug}#producto-${item.id}`} className="dest-link">{item.name}</Link>
                  {' · '}
                  {item.qtyLabel}
                </div>
              ))}
            </div>
          )}
          {confirmedTip > 0 && (
            <p style={{ marginTop: 8, color: 'var(--ink-soft)' }}>
              Incluye ${confirmedTip.toFixed(2)} de aporte al agricultor.
            </p>
          )}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 24 }}>
            <Link to="/mercado" className="btn btn-primary">Volver al mercado</Link>
            <Link to="/cuenta" className="btn btn-ghost">Ver mis reservas</Link>
          </div>
        </section>
      ) : lineItems.length === 0 ? (
        <section className="container page-hero" style={{ maxWidth: 640 }}>
          <div className="eyebrow">Carrito vacío</div>
          <h1>Aún no hay nada en tu carrito.</h1>
          <p className="lede">
            {(pickupFromQuery || storedPickup) && pickupPoint
              ? `El punto elegido es ${pickupPoint.name} · ${pickupPoint.town}. Añade producto en el mercado y vuelve a reservar.`
              : 'Explora el mercado y añade producto fresco — luego vuelves aquí a reservar.'}
          </p>
          <Link to="/mercado" className="btn btn-primary" style={{ marginTop: 24 }}>
            Ir al mercado {Icons.arrow(16, '#F7F1E3')}
          </Link>
        </section>
      ) : (
        <>
          <section className="container page-hero">
            <div className="eyebrow">Reservar</div>
            <h1>Confirmar tu reserva</h1>
            <p className="lede">
              Revisamos tu pedido, escoges el punto de recogido y lo dejamos reservado.
              El cobro todavía no se hace en la app.
            </p>
          </section>

          <section className="container" style={{ marginBottom: 80, display: 'grid', gap: 32, gridTemplateColumns: 'minmax(0, 1fr)' }}>
            <div>
              <div className="cart-heading">
                <h2 className="section-title">Tu carrito · {cartCountLabel(lines, id => getProductById(id)?.unit)}</h2>
                <button
                  type="button"
                  className="btn btn-ghost cart-clear"
                  onClick={() => {
                    if (window.confirm('¿Vaciar el carrito?')) clear();
                  }}
                >
                  Vaciar carrito
                </button>
              </div>
              <div className="card" style={{ padding: 4 }}>
                {lineItems.map(({ line, product }, i, arr) => {
                  const farm = getFarmBySlug(product.farmSlug);
                  const harvestNote = visibleFreshnessNote(product);
                  return (
                    <div
                      key={line.productId}
                      className="checkout-line"
                      style={{ borderBottom: i < arr.length - 1 ? '1px solid var(--line-soft)' : 'none' }}
                    >
                      <Link
                        to={`/finca/${product.farmSlug}#producto-${product.id}`}
                        className="checkout-line-thumb"
                        aria-label={`Ver ${product.name}`}
                      >
                        <ProduceGlyph kind={product.kind} size={56}/>
                      </Link>
                      <div className="checkout-line-body">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <Link
                            to={`/finca/${product.farmSlug}#producto-${product.id}`}
                            className="checkout-line-name"
                          >
                            {product.name}
                          </Link>
                          <FreshnessBadge grade={product.freshness.grade}/>
                        </div>
                        <div>
                          {farm
                            ? <Link to={`/finca/${farm.slug}`} className="checkout-line-farm">{farm.name}</Link>
                            : <span>{product.farmSlug}</span>}
                        </div>
                        <div className="checkout-line-meta">
                          <span>${effectivePrice(product).toFixed(2)}/{priceUnitLabel(product.unit)}</span>
                          {isDiscounted(product) && <span className="checkout-line-discount">Consumo inmediato</span>}
                        </div>
                        {harvestNote && (
                          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{harvestNote}</div>
                        )}
                        <div className="checkout-line-actions">
                          <button type="button" className="qty-btn" onClick={() => setQty(line.productId, line.qty - 1)} aria-label={`Quitar ${stepUnitPhrase(product.unit)} de ${product.name}`}>
                            {Icons.minus(16, '#225A40')}
                          </button>
                          <span className="qty-value" aria-live="polite">{formatQty(line.qty, product.unit)}</span>
                          <button
                            type="button"
                            className="qty-btn"
                            onClick={() => setQty(line.productId, line.qty + 1)}
                            aria-label={`Añadir ${stepUnitPhrase(product.unit)} de ${product.name}`}
                            disabled={product.stock != null && line.qty >= product.stock}
                            style={{ opacity: product.stock != null && line.qty >= product.stock ? 0.45 : 1 }}
                          >
                            {Icons.plus(16, '#225A40')}
                          </button>
                          <button type="button" className="checkout-remove" onClick={() => remove(line.productId)}>
                            Quitar
                          </button>
                        </div>
                      </div>
                      <div className="checkout-line-price">
                        ${(effectivePrice(product) * line.qty).toFixed(2)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h2 className="section-title" style={{ marginBottom: 16 }}>Recogido</h2>
              <div className="card card-pad" style={{ padding: 16 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label className="field-label" htmlFor="checkout-pickup">Punto de recogido</label>
                  <select
                    id="checkout-pickup"
                    className="field-select"
                    value={selectedPickup}
                    onChange={e => setCheckoutChoice({ punto: e.target.value })}
                  >
                    <option value="">Escoge un punto</option>
                    {pickupPoints.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                {!pickupPoint && (
                  <p style={{ margin: '12px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                    Escoge dónde vas a recoger el pedido.
                  </p>
                )}
                {pickupPoint && (
                  <div style={{
                    marginTop: 14, padding: 12, borderRadius: 12, background: 'var(--crema)',
                    fontSize: 13, color: 'var(--ink-soft)',
                  }}>
                    {pickupPoint.town} · {pickupPoint.street} · {formatSchedule(pickupPoint.schedule)} · {pickupTodayLabel(pickupPoint.schedule)} · próximo recogido {formatPickupWhen(pickupPoint.schedule)} · Recogido gratis
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 16px' }}>
                      <Link to={`/mapa?punto=${pickupPoint.id}`} className="pickup-map-link">Ver en el mapa</Link>
                      <PickupDirectionsLink point={pickupPoint} />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div>
              <h2 className="section-title" style={{ marginBottom: 16 }}>Aporte al agricultor</h2>
              <div className="card card-pad" style={{ padding: 16 }}>
                <p style={{ fontSize: 13, color: 'var(--muted)', margin: '0 0 12px' }}>
                  Suma directa al agricultor. Se anota en la reserva. El cobro todavía no se hace en la app.
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {[0, 2, 5, 10].map(t => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setCheckoutChoice({ aporte: t })}
                      className={`chip ${tip === t ? 'active' : ''}`}
                      style={{ cursor: 'pointer' }}
                    >
                      {t === 0 ? 'Sin aporte' : `+ $${t}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <h2 className="section-title" style={{ marginBottom: 16 }}>Total</h2>
              <div className="card card-pad" style={{ padding: 20 }}>
                {[
                  ['Subtotal', `$${subtotal.toFixed(2)}`],
                  ['Aporte al agricultor', tip > 0 ? `+ $${tip.toFixed(2)}` : '—'],
                  ['Recogido comunitario', 'Gratis'],
                ].map(([k, v], i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', fontSize: 14, color: 'var(--ink-soft)' }}>
                    <span>{k}</span>
                    <span>{v}</span>
                  </div>
                ))}
                <div className="divider" style={{ margin: '12px 0' }}/>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span style={{ fontSize: 16, fontWeight: 600 }}>Total reservado</span>
                  <span className="serif" style={{ fontSize: 32, fontWeight: 500, color: 'var(--savia)' }}>
                    ${total.toFixed(2)}
                  </span>
                </div>
              </div>

              {error && <p style={{ color: 'var(--tierra)' }}>{error}</p>}

              {sessionLoading ? (
                <p style={{ marginTop: 16, color: 'var(--muted)' }}>Cargando tu cuenta…</p>
              ) : !userId ? (
                <>
                  <Link to={loginHref(checkoutReturn)} className="btn btn-primary" style={{ width: '100%', marginTop: 16, padding: '18px 20px', fontSize: 16 }}>
                    Entra para reservar
                  </Link>
                  <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                    ¿No tienes cuenta? <Link to={withReturnTo('/onboarding/consumidor', checkoutReturn)} className="text-link">Crear una</Link>
                  </p>
                </>
              ) : !profile ? (
                <Link to={withReturnTo('/onboarding/consumidor', checkoutReturn)} className="btn btn-primary" style={{ width: '100%', marginTop: 16, padding: '18px 20px', fontSize: 16 }}>
                  Completa tu cuenta para reservar
                </Link>
              ) : profile.type !== 'consumidor' ? (
                <>
                  <p style={{ marginTop: 16 }}>Para reservar un pedido hace falta una cuenta de consumidor.</p>
                  <Link to="/cuenta" className="btn btn-ghost" style={{ width: '100%', marginTop: 8 }}>Ir a tu panel</Link>
                </>
              ) : (
                <>
                {needsPhone && (
                  <div className="field" style={{ marginTop: 16 }}>
                    <label className="field-label" htmlFor="checkout-phone">Teléfono</label>
                    <input
                      id="checkout-phone"
                      className="field-input"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={event => setPhone(event.target.value)}
                      placeholder="787-555-0100"
                    />
                    <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                      La finca ve este teléfono en el pedido para el recogido. {PHONE_HINT}
                    </p>
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%', marginTop: 16, padding: '18px 20px', fontSize: 16 }}
                  disabled={busy || !selectedPickup}
                  onClick={() => void reserve()}
                >
                  {busy ? 'Reservando…' : `Reservar pedido · $${total.toFixed(2)}`}
                </button>
                </>
              )}
            </div>
          </section>
        </>
      )}
    </CatalogStatus>
  );
}
