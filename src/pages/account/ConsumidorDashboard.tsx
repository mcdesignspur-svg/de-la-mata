import { PickupOptions } from '../../components/PickupOptions';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icons } from '../../components/primitives';
import type { ConsumidorProfile } from '../../auth/ProfileContext';
import { useCart } from '../../cart/CartContext';
import { useProfile } from '../../auth/ProfileContext';
import { availableCountByFarm, effectivePrice, farmAvailabilityLabel, formatQty } from '../../data/products';
import { useCatalog } from '../../catalog/CatalogContext';
import { authErrorMessage, isMissingColumn, neon } from '../../lib/neon';
import { canCancelReservation, formatOrderDate, lateCancelNote, labelOrderStatus, orderChargeNote, orderSteps } from '../../lib/orderStatus';
import { labelCajitaSize, labelCajitaStatus } from '../../lib/cajita';
import { formatPickupWhen, formatSchedule, pickupTodayLabel, savePickupChoice } from '../../lib/pickup';
import { PickupDirectionsLink } from '../../components/PickupDirectionsLink';
import { formatPhone, isValidPhone, PHONE_HINT } from '../../lib/phone';
import { clearProfileDraft, draftText, readProfileDraft, saveProfileDraft } from '../../lib/profileDraft';
import { useRefreshOnVisible, useRefreshWhileVisible } from '../../lib/useRefreshOnVisible';
import { subscribeCajitaChanged } from '../../lib/cajitaSync';
import { announceOrderChanged, subscribeOrderChanged } from '../../lib/orderSync';

type OrderRow = {
  id: string;
  status: string;
  total: number;
  tip: number;
  created_at: string;
  pickup_id: string;
  buyer_phone: string;
};

type OrderItemRow = {
  order_id: string;
  product_id: string;
  name: string;
  qty: number;
  line_total: number;
  farm_slug: string;
  fulfillment_status: string;
};

type CajitaRow = {
  id: string;
  size: string;
  status: string;
  pickup_id: string;
};

const PAST_PAGE = 5;
const CATALOG_REORDER_NOTE = 'No pudimos revisar la cosecha disponible. Inténtalo de nuevo.';

export function ConsumidorDashboard({ profile }: { profile: ConsumidorProfile }) {
  const { lines, subtotal, itemCount, refill } = useCart();
  const navigate = useNavigate();
  const { getPickupById, getProductById, getFarmBySlug, farms, products, pickupPoints, reload, loading: catalogLoading, error: catalogError } = useCatalog();
  const availableByFarm = availableCountByFarm(products);
  const catalogMissing = catalogLoading || Boolean(catalogError);
  const { saveProfile, ensureSession } = useProfile();
  const pickup = getPickupById(profile.pickupId);
  const draft = readProfileDraft(profile.userId);
  const restored = draft?.type === 'consumidor' ? draft : null;
  const [editing, setEditing] = useState(Boolean(restored));
  const [name, setName] = useState(draftText(restored?.name, profile.name));
  const [phone, setPhone] = useState(draftText(restored?.phone, profile.phone));
  const [town, setTown] = useState(draftText(restored?.town, profile.town));
  const [household, setHousehold] = useState(draftText(restored?.household, String(profile.householdSize)));
  const [pickupId, setPickupId] = useState(draftText(restored?.pickupId, profile.pickupId));
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [saved, setSaved] = useState(false);
  const [reorderNote, setReorderNote] = useState<{ id: string; message: string } | null>(null);
  const loadId = useRef(0);
  const ordersLoadedRef = useRef(false);
  const [cancellingId, setCancellingId] = useState('');
  const cancellingRef = useRef(false);
  const [cancelError, setCancelError] = useState<{ id: string; message: string } | null>(null);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [items, setItems] = useState<OrderItemRow[]>([]);
  const [cajita, setCajita] = useState<CajitaRow | null>(null);
  const [cajitaLoaded, setCajitaLoaded] = useState(false);
  const cajitaLoadedRef = useRef(false);
  const [cajitaError, setCajitaError] = useState<string | null>(null);
  const [cajitaLoading, setCajitaLoading] = useState(true);
  const cajitaPickup = cajita ? getPickupById(cajita.pickup_id) : undefined;
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [pastShown, setPastShown] = useState(PAST_PAGE);
  const phoneRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) return;
    saveProfileDraft(profile.userId, { type: 'consumidor', name, phone, town, household, pickupId });
  }, [editing, profile.userId, name, phone, town, household, pickupId]);

  const load = async (quiet = false) => {
    const request = ++loadId.current;
    if (!quiet) setLoadingOrders(true);
    const [{ data: orderRows, error: orderError }, { data: cajitaRows, error: cajitaLoadError }] = await Promise.all([
      neon
        .from('orders')
        .select('id, status, total, tip, created_at, pickup_id, buyer_phone')
        .eq('buyer_user_id', profile.userId)
        .order('created_at', { ascending: false }),
      neon
        .from('cajita_reservations')
        .select('id, size, status, pickup_id')
        .eq('user_id', profile.userId)
        .neq('status', 'cancelada')
        .order('created_at', { ascending: false })
        .limit(1),
    ]);
    if (request !== loadId.current) return;
    setCajitaLoading(false);
    if (!cajitaLoadError) {
      setCajita(((cajitaRows ?? []) as CajitaRow[])[0] ?? null);
      cajitaLoadedRef.current = true;
      setCajitaLoaded(true);
      setCajitaError(null);
    } else if (!cajitaLoadedRef.current) {
      // When the reservations also failed, their retry reloads the cajita too.
      const message = authErrorMessage(cajitaLoadError);
      setCajitaError(orderError
        ? null
        : message !== cajitaLoadError.message ? message : 'Inténtalo de nuevo en un momento.');
    }
    if (orderError) {
      // A failed refresh keeps the reservations already on screen.
      if (ordersLoadedRef.current) {
        setLoadingOrders(false);
        return;
      }
      const message = authErrorMessage(orderError);
      setError(message !== orderError.message ? message : 'No se pudieron cargar tus reservas.');
      setLoadingOrders(false);
      return;
    }
    const nextOrders = ((orderRows ?? []) as Array<Omit<OrderRow, 'buyer_phone'> & { buyer_phone?: string }>).map(order => ({
      ...order,
      buyer_phone: order.buyer_phone ?? '',
    }));
    if (nextOrders.length === 0) {
      ordersLoadedRef.current = true;
      setOrders(nextOrders);
      setItems([]);
      setError(null);
      setLoadingOrders(false);
      return;
    }
    const withFarmStatus = await neon
      .from('order_items')
      .select('order_id, product_id, name, qty, line_total, farm_slug, fulfillment_status')
      .in('order_id', nextOrders.map(order => order.id));
    const itemResult = isMissingColumn(withFarmStatus.error)
      ? await neon
        .from('order_items')
        .select('order_id, product_id, name, qty, line_total, farm_slug')
        .in('order_id', nextOrders.map(order => order.id))
      : withFarmStatus;
    if (request !== loadId.current) return;
    if (itemResult.error && ordersLoadedRef.current) {
      setLoadingOrders(false);
      return;
    }
    setOrders(nextOrders);
    if (itemResult.error) {
      const message = authErrorMessage(itemResult.error);
      setError(message !== itemResult.error.message ? message : 'No se pudieron cargar los productos de tus reservas.');
    } else {
      ordersLoadedRef.current = true;
      setError(null);
      setItems(((itemResult.data ?? []) as Array<Omit<OrderItemRow, 'fulfillment_status' | 'farm_slug'> & { farm_slug?: string; fulfillment_status?: string }>).map(item => ({
        ...item,
        farm_slug: item.farm_slug ?? '',
        fulfillment_status: item.fulfillment_status ?? 'reservado',
      })));
    }
    setLoadingOrders(false);
  };

  useEffect(() => { void load(); }, [profile.userId]);
  useRefreshOnVisible(() => { void load(true); }, Boolean(profile.userId));
  useRefreshWhileVisible(() => { void load(true); }, Boolean(profile.userId));
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => subscribeCajitaChanged(() => { void loadRef.current(true); }), []);
  useEffect(() => subscribeOrderChanged(() => { void loadRef.current(true); }), []);

  const saveDetails = async (event: FormEvent) => {
    event.preventDefault();
    if (savingRef.current) return;
    setSaveError(null);
    setSaved(false);
    const householdSize = Number(household);
    if (!name.trim() || !town.trim() || !pickupId || !Number.isInteger(householdSize) || householdSize < 1 || householdSize > 20) {
      setSaveError('Revisa el nombre, el pueblo, las personas del hogar y el punto de recogido.');
      return;
    }
    if (!isValidPhone(phone)) {
      setSaveError(PHONE_HINT);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    const pickupChanged = pickupId !== profile.pickupId;
    try {
      await saveProfile({
        type: 'consumidor',
        name: name.trim(),
        email: profile.email,
        phone: phone.trim(),
        town: town.trim(),
        householdSize,
        pickupId,
        cajitaInterested: profile.cajitaInterested,
      });
      if (pickupChanged) savePickupChoice(pickupId);
      clearProfileDraft(profile.userId);
      setEditing(false);
      setSaved(true);
    } catch (err) {
      setSaveError(authErrorMessage(err) || 'No se pudieron guardar los cambios.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const reorder = (orderId: string) => {
    if (catalogMissing) {
      setReorderNote({ id: orderId, message: CATALOG_REORDER_NOTE });
      return;
    }
    setReorderNote(null);
    const orderItems = items.filter(item => item.order_id === orderId);
    const wanted: { productId: string; qty: number }[] = [];
    let skipped = 0;
    let reduced = 0;
    for (const item of orderItems) {
      const product = getProductById(item.product_id);
      if (!product || product.stock <= 0) {
        skipped += 1;
        continue;
      }
      const qty = Math.min(Number(item.qty), product.stock);
      if (qty < Number(item.qty)) reduced += 1;
      wanted.push({ productId: item.product_id, qty });
    }
    if (wanted.length === 0) {
      setReorderNote({ id: orderId, message: 'Nada de esa reserva está disponible ahora.' });
      return;
    }
    refill(wanted, skipped > 0 || reduced > 0
      ? 'Pusimos en el carrito lo que sigue disponible. Revisa las cantidades antes de reservar.'
      : undefined);
    navigate('/checkout');
  };

  const cancelOrder = async (id: string) => {
    if (cancellingRef.current) return;
    if (!window.confirm('¿Cancelar esta reserva? El producto vuelve a estar disponible.')) return;
    cancellingRef.current = true;
    setCancellingId(id);
    setCancelError(null);
    const fail = (message: string) => setCancelError({ id, message });
    try {
      if (!(await ensureSession())) {
        fail('Tu sesión terminó. Entra otra vez para cancelar.');
        return;
      }
      const { error: rpcError } = await neon.rpc('set_order_status', { p_order_id: id, p_status: 'cancelado' });
      if (rpcError) {
        const message = authErrorMessage(rpcError);
        // The cancellation may have been saved even if its answer was lost.
        const [{ data: order }, { data: orderItems }] = await Promise.all([
          neon.from('orders').select('id, status').eq('id', id).maybeSingle(),
          neon.from('order_items').select('fulfillment_status').eq('order_id', id),
        ]);
        const status = (order as { status?: string } | null)?.status;
        if (status !== 'cancelado') {
          if (status) await load(true);
          const itemStatuses = ((orderItems ?? []) as { fulfillment_status?: string }[]).map(item => item.fulfillment_status ?? 'reservado');
          if (!status || canCancelReservation(status, itemStatuses)) {
            fail(message !== rpcError.message ? message : 'No se pudo cancelar la reserva.');
          } else {
            fail(lateCancelNote(status));
          }
          return;
        }
      }
      loadId.current += 1;
      setOrders(current => current.map(order => order.id === id ? { ...order, status: 'cancelado' } : order));
      announceOrderChanged();
      await load(true);
      await reload();
    } catch (err) {
      const message = authErrorMessage(err);
      fail(err && typeof err === 'object' && 'message' in err && message === err.message
        ? 'No se pudo cancelar la reserva.'
        : message);
    } finally {
      cancellingRef.current = false;
      setCancellingId('');
    }
  };

  const needsPhone = !isValidPhone(profile.phone);
  const hasOpenPickup = Boolean(cajita) || orders.some(order => order.status === 'reservado' || order.status === 'empacado');
  const startEdit = (focusPhone = false) => {
    setName(profile.name);
    setPhone(formatPhone(profile.phone));
    setTown(profile.town);
    setHousehold(String(profile.householdSize));
    setPickupId(catalogMissing || pickupPoints.some(point => point.id === profile.pickupId) ? profile.pickupId : '');
    setEditing(true);
    setSaved(false);
    setSaveError(null);
    if (focusPhone) requestAnimationFrame(() => phoneRef.current?.focus());
  };

  const cartProducts = lines
    .map(l => ({ line: l, product: getProductById(l.productId) }))
    .filter((x): x is { line: typeof lines[number]; product: NonNullable<ReturnType<typeof getProductById>> } => Boolean(x.product));
  const openOrders = orders.filter(order => order.status === 'reservado' || order.status === 'empacado');
  const pastOrders = orders.filter(order => order.status !== 'reservado' && order.status !== 'empacado');

  const renderOrder = (order: OrderRow) => {
    const orderPickup = getPickupById(order.pickup_id);
    const orderItems = items.filter(item => item.order_id === order.id);
    const itemsUnknown = Boolean(error) && orderItems.length === 0;
    const canCancel = !itemsUnknown && canCancelReservation(order.status, orderItems.map(item => item.fulfillment_status));
    return (
      <div key={order.id} className="card card-pad" style={{ padding: 14 }}>
        <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>
          {order.id.slice(0, 8)} · {formatOrderDate(order.created_at, true)}
        </div>
        <div style={{ marginTop: 4 }}>${Number(order.total).toFixed(2)} · {labelOrderStatus(order.status)}</div>
        {Number(order.tip) > 0 && (
          <div style={{ fontSize: 12, color: 'var(--ink-soft)', marginTop: 2 }}>
            Incluye ${Number(order.tip).toFixed(2)} de aporte al agricultor
          </div>
        )}
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
          {orderChargeNote(order.status) && <div>{orderChargeNote(order.status)}</div>}
          <div>
            {orderPickup
              ? <Link to={`/mapa?punto=${orderPickup.id}`} className="pickup-map-link">{orderPickup.name}</Link>
              : catalogMissing ? 'Punto de recogido elegido' : 'Punto de recogido ya no disponible'}
          </div>
          <div>
            {[
              orderPickup?.street ?? '',
              orderPickup?.town ?? '',
              orderPickup ? formatSchedule(orderPickup.schedule) : '',
              orderPickup && (order.status === 'reservado' || order.status === 'empacado')
                ? `próximo recogido ${formatPickupWhen(orderPickup.schedule)}`
                : '',
            ].filter(Boolean).join(' · ')}
          </div>
          {orderPickup && (order.status === 'reservado' || order.status === 'empacado') && (
            <PickupDirectionsLink point={orderPickup} />
          )}
          {isValidPhone(order.buyer_phone) && (order.status === 'reservado' || order.status === 'empacado') && (
            <div>
              Teléfono para el recogido:{' '}
              <a href={`tel:${order.buyer_phone.replace(/[^\d+]/g, '')}`} className="text-link" style={{ display: 'inline-flex' }}>
                {formatPhone(order.buyer_phone)}
              </a>
            </div>
          )}
        </div>
        {order.status !== 'cancelado' && (
          <div className="order-steps" aria-label="Estado del pedido">
            {orderSteps.map(step => {
              const currentIndex = orderSteps.indexOf(order.status as typeof orderSteps[number]);
              const stepIndex = orderSteps.indexOf(step);
              const state = stepIndex < currentIndex ? 'is-done' : stepIndex === currentIndex ? 'is-current' : '';
              return (
                <span key={step} className={`order-step ${state}`.trim()} aria-current={state === 'is-current' ? 'step' : undefined}>
                  {labelOrderStatus(step)}
                </span>
              );
            })}
          </div>
        )}
        {orderItems.length > 0 && (
          <div style={{ fontSize: 13, marginTop: 8, display: 'grid', gap: 4 }}>
            {orderItems.map(item => {
              const farm = getFarmBySlug(item.farm_slug);
              const product = getProductById(item.product_id);
              const gone = !catalogMissing && !product;
              const productTo = item.farm_slug && !gone ? `/finca/${item.farm_slug}#producto-${item.product_id}` : '';
              return (
              <div key={`${item.order_id}-${item.product_id}`} style={{ overflowWrap: 'anywhere' }}>
                <div>
                  {productTo
                    ? <Link to={productTo} className="dest-link">{item.name}</Link>
                    : item.name}
                  {' · '}
                  {product ? formatQty(Number(item.qty), product.unit) : String(Number(item.qty))}
                  {` · $${Number(item.line_total).toFixed(2)}`}
                  {order.status !== 'cancelado' ? ` · ${labelOrderStatus(item.fulfillment_status)}` : ''}
                </div>
                {gone && <div style={{ color: 'var(--muted)' }}>Ya no está en el mercado</div>}
                <div>
                  {farm
                    ? <Link to={`/finca/${farm.slug}`} className="dest-link">{farm.name}</Link>
                    : catalogMissing ? null : 'Finca ya no está en el mercado'}
                </div>
              </div>
              );
            })}
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          <Link to={`/checkout?reserva=${order.id}`} className="btn btn-ghost">
            Ver reserva
          </Link>
          {orderItems.length > 0 && (
            <button type="button" className="btn btn-primary" onClick={() => reorder(order.id)}>
              Pedir otra vez
            </button>
          )}
          {canCancel && (
            <button type="button" className="btn btn-ghost" disabled={Boolean(cancellingId)} onClick={() => void cancelOrder(order.id)}>
              {cancellingId === order.id ? 'Cancelando…' : 'Cancelar reserva'}
            </button>
          )}
          {reorderNote?.id === order.id && (reorderNote.message !== CATALOG_REORDER_NOTE || catalogMissing) && (
            <p role="status" style={{ margin: 0, fontSize: 14, color: 'var(--ink-soft)', width: '100%' }}>{reorderNote.message}</p>
          )}
          {cancelError?.id === order.id && order.status !== 'cancelado' && (
            <p role="alert" style={{ margin: 0, fontSize: 14, color: 'var(--tierra)', width: '100%' }}>
              {canCancel ? cancelError.message : lateCancelNote(order.status)}
            </p>
          )}
          {order.status === 'reservado' && !canCancel && !itemsUnknown && cancelError?.id !== order.id && (
            <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-soft)', width: '100%' }}>
              Una finca ya empezó a preparar el pedido. Ya no se puede cancelar.
            </p>
          )}
        </div>
      </div>
    );
  };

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
        {saved && <p role="status" style={{ margin: '12px 0 0', color: 'var(--savia)' }}>Guardamos tus datos.</p>}
      </section>

      {catalogError && !catalogLoading && (
        <section className="container" style={{ marginBottom: 32 }}>
          <div className="card card-pad">
            <div className="eyebrow">Mercado</div>
            <p style={{ margin: '8px 0 4px', fontWeight: 600 }}>No pudimos cargar las fincas y los puntos de recogido.</p>
            <p style={{ margin: '0 0 12px', color: 'var(--tierra)' }}>
              {catalogError.startsWith('No hay conexión') ? catalogError : 'Inténtalo de nuevo en un momento.'}
            </p>
            <button type="button" className="btn btn-primary" style={{ minHeight: 44 }} onClick={() => void reload()}>
              Intentar de nuevo
            </button>
          </div>
        </section>
      )}

      {needsPhone && hasOpenPickup && !editing && (
        <section className="container" style={{ marginBottom: 32 }}>
          <div className="card card-pad">
            <div className="eyebrow">Teléfono</div>
            <p style={{ margin: '8px 0 12px' }}>
              Tienes un recogido pendiente y la cuenta no tiene un teléfono de 10 dígitos. La finca lo necesita para llamarte.
            </p>
            <button type="button" className="btn btn-primary" onClick={() => startEdit(true)}>
              Añadir teléfono
            </button>
          </div>
        </section>
      )}

      {!cajitaLoaded && cajitaError && (
        <section className="container" style={{ marginBottom: 32 }}>
          <div className="card card-pad">
            <div className="eyebrow">Cajita Local</div>
            <p style={{ margin: '8px 0 4px', fontWeight: 600 }}>No pudimos cargar tu cajita.</p>
            <p style={{ margin: '0 0 12px', color: 'var(--tierra)' }}>{cajitaError}</p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 44 }}
              onClick={() => {
                setCajitaError(null);
                setCajitaLoading(true);
                void load(true);
              }}
            >
              Intentar de nuevo
            </button>
          </div>
        </section>
      )}

      {!cajitaLoaded && cajitaLoading && (profile.cajitaInterested || !loadingOrders) && (
        <section className="container" style={{ marginBottom: 32 }}>
          <div className="card card-pad">
            <div className="eyebrow">Cajita Local</div>
            <p style={{ margin: '8px 0 0', color: 'var(--muted)' }}>Cargando tu cajita…</p>
          </div>
        </section>
      )}

      {cajitaLoaded && (profile.cajitaInterested || cajita) && (
        <section className="container" style={{ marginBottom: 32 }}>
          <div className="card card-pad">
            <div className="eyebrow">Cajita Local</div>
            {cajita ? (
              <p style={{ margin: '8px 0 12px' }}>
                Cajita {labelCajitaSize(cajita.size)} · {labelCajitaStatus(cajita.status)} · {cajitaPickup
                  ? <Link to={`/mapa?punto=${cajitaPickup.id}`} className="pickup-map-link">{cajitaPickup.name}</Link>
                  : catalogMissing ? 'punto de recogido elegido' : 'punto de recogido ya no disponible'}
                {cajitaPickup ? ` · ${cajitaPickup.street} · ${cajitaPickup.town}` : ''}.
                {cajita.status === 'pausada'
                  ? ' Está pausada.'
                  : ` Próximo recogido: ${formatPickupWhen(cajitaPickup?.schedule ?? '')}.`}
                {' '}Sin cobro todavía.
                {isValidPhone(profile.phone) && (
                  <>
                    {' '}La finca tiene este teléfono para el recogido:{' '}
                    <a href={`tel:${profile.phone.replace(/[^\d+]/g, '')}`} className="text-link" style={{ display: 'inline-flex' }}>
                      {formatPhone(profile.phone)}
                    </a>
                    .
                  </>
                )}
              </p>
            ) : (
              <p style={{ margin: '8px 0 12px' }}>Tienes interés en la cajita semanal. La reserva se guarda sin cobro.</p>
            )}
            <div className="cuenta-actions">
              {cajitaPickup && cajita?.status !== 'pausada' && <PickupDirectionsLink point={cajitaPickup} />}
              <Link to="/cajita" className="btn btn-primary">{cajita ? 'Ver mi cajita' : 'Reservar cajita'}</Link>
            </div>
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
                      <Link to={`/finca/${product.farmSlug}#producto-${product.id}`} className="dest-link">{product.name}</Link>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                        {farm
                          ? <Link to={`/finca/${farm.slug}`} className="dest-link">{farm.name}</Link>
                          : 'Finca ya no está en el mercado'}
                        {' · '}
                        {formatQty(line.qty, product.unit)}
                      </div>
                    </div>
                    <div className="serif" style={{ fontSize: 15, fontWeight: 500, color: 'var(--savia)' }}>
                      ${(effectivePrice(product) * line.qty).toFixed(2)}
                    </div>
                  </div>
                );
              })}
              {cartProducts.length > 3 && (
                <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                  y {cartProducts.length - 3} más en el carrito
                </div>
              )}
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
        <h2 className="section-title" style={{ marginBottom: 16 }}>Mis datos</h2>
        <div className="card card-pad" style={{ padding: 16 }}>
          {!editing ? (
            <>
              <div style={{ fontSize: 15, fontWeight: 600 }}>{profile.name}</div>
              <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2, overflowWrap: 'anywhere' }}>{profile.email}</div>
              <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
                {isValidPhone(profile.phone) ? formatPhone(profile.phone) : 'Sin teléfono de 10 dígitos. La finca lo necesita para el recogido.'}
              </div>
              <div style={{ fontSize: 15, fontWeight: 600, marginTop: 12 }}>
                {pickup
                  ? <Link to={`/mapa?punto=${pickup.id}`} className="pickup-map-link">{pickup.name}</Link>
                  : catalogMissing && profile.pickupId
                    ? (catalogLoading ? 'Cargando tu punto de recogido…' : 'Punto de recogido elegido')
                    : 'Sin punto elegido'}
              </div>
              {pickup && (
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                  {pickup.street} · {pickup.town} · {formatSchedule(pickup.schedule)} · {pickupTodayLabel(pickup.schedule)} · próximo recogido {formatPickupWhen(pickup.schedule)}
                </div>
              )}
              <div className="cuenta-actions">
                {pickup && <PickupDirectionsLink point={pickup} />}
                <button type="button" className="btn btn-ghost" onClick={() => startEdit()}>
                  Cambiar datos y recogido
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={event => void saveDetails(event)} style={{ display: 'grid', gap: 12 }}>
              <div className="field">
                <label className="field-label" htmlFor="cuenta-name">Nombre</label>
                <input id="cuenta-name" maxLength={80} className="field-input" disabled={saving} value={name} onChange={e => setName(e.target.value)} autoComplete="name" required />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="cuenta-phone">Teléfono</label>
                <input ref={phoneRef} id="cuenta-phone" className="field-input" disabled={saving} type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} required />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="cuenta-town">Pueblo</label>
                <input id="cuenta-town" maxLength={80} className="field-input" disabled={saving} value={town} onChange={e => setTown(e.target.value)} required />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="cuenta-household">Personas en el hogar</label>
                <input id="cuenta-household" className="field-input" disabled={saving} type="number" inputMode="numeric" min="1" max="20" step="1" value={household} onChange={e => setHousehold(e.target.value)} required />
              </div>
              {catalogMissing ? (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                  Tu punto de recogido se queda igual. Podrás cambiarlo cuando carguen los puntos.
                </p>
              ) : (
              <div className="field">
                <label className="field-label" htmlFor="cuenta-pickup">Punto de recogido</label>
                <select id="cuenta-pickup" className="field-select" disabled={saving} value={pickupId} onChange={e => setPickupId(e.target.value)} required>
                  <option value="" disabled>Escoge un punto</option>
                  <PickupOptions points={pickupPoints} />
                </select>
                {pickupPoints.find(point => point.id === pickupId) && (
                  <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 8 }}>
                    {pickupPoints.find(point => point.id === pickupId)?.town}
                    {' · '}
                    {pickupPoints.find(point => point.id === pickupId)?.street}
                    {' · '}
                    {formatSchedule(pickupPoints.find(point => point.id === pickupId)?.schedule ?? '')}
                    {' · próximo recogido '}
                    {formatPickupWhen(pickupPoints.find(point => point.id === pickupId)?.schedule ?? '')}
                  </div>
                )}
              </div>
              )}
              {saveError && <p role="alert" style={{ color: 'var(--tierra)', margin: 0 }}>{saveError}</p>}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</button>
                <button type="button" className="btn btn-ghost" disabled={saving} onClick={() => {
                  clearProfileDraft(profile.userId);
                  setEditing(false);
                }}>Cancelar</button>
              </div>
            </form>
          )}
        </div>
      </section>

      <section className="container" style={{ marginBottom: 32 }}>
        <h2 className="section-title" style={{ marginBottom: 16 }}>Mis reservas</h2>
        {error && !loadingOrders && <p style={{ color: 'var(--tierra)' }}>{error}</p>}
        {error && !loadingOrders && (
          <button
            type="button"
            className="btn btn-primary"
            style={{ marginBottom: 12, minHeight: 44 }}
            onClick={() => void load()}
          >
            Intentar de nuevo
          </button>
        )}
        {loadingOrders ? (
          <div className="card card-pad" style={{ color: 'var(--muted)' }}>Cargando tus reservas…</div>
        ) : orders.length === 0 && !error ? (
          <div className="card card-pad" style={{ color: 'var(--muted)' }}>
            Aún no tienes reservas. Visita el mercado para comenzar.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 20 }}>
            {([
              ['Por recoger', openOrders],
              ['Anteriores', pastOrders],
            ] as const).map(([title, group]) => group.length === 0 ? null : (
              <div key={title}>
                <div className="eyebrow" style={{ marginBottom: 10 }}>{title}</div>
                <div style={{ display: 'grid', gap: 10 }}>
                  {(title === 'Anteriores' ? group.slice(0, pastShown) : group).map(renderOrder)}
                </div>
                {title === 'Anteriores' && group.length > pastShown && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ marginTop: 12, width: '100%' }}
                    onClick={() => setPastShown(count => count + PAST_PAGE)}
                  >
                    Ver más reservas ({group.length - pastShown})
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="container" style={{ marginBottom: 80 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
          <h2 className="section-title" style={{ margin: 0 }}>Fincas en el mercado</h2>
          <Link to="/mercado" style={{ fontSize: 13, color: 'var(--savia)', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>Ver todas</Link>
        </div>
        {catalogMissing && (
          <p style={{ margin: 0, color: 'var(--muted)' }}>
            {catalogLoading ? 'Cargando las fincas…' : 'Las fincas aparecen aquí cuando cargue el mercado.'}
          </p>
        )}
        <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
          {farms.map(f => (
            <Link key={f.slug} to={`/finca/${f.slug}`} className="card card-pad" style={{ display: 'block', padding: 16 }}>
              <div className="eyebrow">{f.region}</div>
              <div className="serif" style={{ fontSize: 18, fontWeight: 500, margin: '4px 0 2px' }}>{f.name}</div>
              <div style={{ fontSize: 12, color: 'var(--muted)' }}>{f.farmer}</div>
              {!catalogMissing && (
                <div style={{ fontSize: 12, marginTop: 6, color: availableByFarm.get(f.slug) ? 'var(--savia)' : 'var(--tierra)' }}>
                  {farmAvailabilityLabel(availableByFarm.get(f.slug) ?? 0)}
                </div>
              )}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
