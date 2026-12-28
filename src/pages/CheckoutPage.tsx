import { PickupOptions } from '../components/PickupOptions';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Icons, ProduceGlyph } from '../components/primitives';
import { readStoredCart, readTipChoice, saveTipChoice, TIP_OPTIONS, useCart } from '../cart/CartContext';
import { cartCountLabel, effectivePrice, formatQty, isDiscounted, priceUnitLabel, stepUnitPhrase, visibleFreshnessNote } from '../data/products';
import { FreshnessBadge } from '../components/FreshnessBadge';
import { useCatalog } from '../catalog/CatalogContext';
import { CatalogStatus } from '../components/CatalogStatus';
import { SessionCheckStatus } from '../components/SessionCheckStatus';
import { sessionEndedNotice, useProfile } from '../auth/ProfileContext';
import { authErrorMessage, isMissingColumn, neon } from '../lib/neon';
import { loginHref, withReturnTo } from '../lib/returnTo';
import { formatPickupWhen, formatSchedule, pickupTodayLabel, readPickupChoice, savePickupChoice } from '../lib/pickup';
import { PickupDirectionsLink } from '../components/PickupDirectionsLink';
import { formatPhone, isValidPhone, PHONE_HINT } from '../lib/phone';
import { clearPhoneDraft, readPhoneDraft, savePhoneDraft } from '../lib/phoneDraft';
import { canCancelReservation, lateCancelNote, formatOrderDate, labelOrderStatus, orderChargeNote, orderSteps } from '../lib/orderStatus';
import { useRefreshOnVisible, useRefreshWhileVisible } from '../lib/useRefreshOnVisible';
import { announceOrderChanged, subscribeOrderChanged } from '../lib/orderSync';

const ORDER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SavedOrder = {
  id: string;
  status: string;
  tip: number;
  total: number;
  createdAt: string;
  pickupId: string;
  buyerPhone: string;
};

type SavedItem = {
  id: string;
  name: string;
  farmSlug: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
  fulfillmentStatus: string;
};

async function loadSavedItems(orderId: string): Promise<{ items: SavedItem[]; error: { message: string } | null }> {
  const withStatus = await neon
    .from('order_items')
    .select('product_id, name, qty, farm_slug, unit_price, line_total, fulfillment_status')
    .eq('order_id', orderId);
  const result = isMissingColumn(withStatus.error)
    ? await neon
      .from('order_items')
      .select('product_id, name, qty, farm_slug, unit_price, line_total')
      .eq('order_id', orderId)
    : withStatus;
  if (result.error) return { items: [], error: result.error };
  const rows = (result.data ?? []) as Array<{
    product_id: string;
    name: string;
    qty: number;
    farm_slug: string;
    unit_price: number;
    line_total: number;
    fulfillment_status?: string;
  }>;
  return {
    error: null,
    items: rows.map(item => ({
      id: item.product_id,
      name: item.name,
      farmSlug: item.farm_slug,
      qty: Number(item.qty),
      unitPrice: Number(item.unit_price),
      lineTotal: Number(item.line_total),
      fulfillmentStatus: item.fulfillment_status ?? 'reservado',
    })),
  };
}

function reservationCopy(status: string): { eyebrow: string; title: string; note: string } {
  if (status === 'cancelado') {
    return {
      eyebrow: 'Reserva cancelada',
      title: 'Esta reserva se canceló.',
      note: 'El producto volvió a estar disponible. Puedes pedir otra vez desde aquí.',
    };
  }
  if (status === 'empacado') {
    return {
      eyebrow: 'Pedido empacado',
      title: 'Tu pedido ya está empacado.',
      note: 'Recógelo en el punto elegido. El cobro todavía no se hace en la app.',
    };
  }
  if (status === 'recogido') {
    return {
      eyebrow: 'Pedido recogido',
      title: 'Este pedido ya se recogió.',
      note: 'Quedó en tu cuenta. El cobro todavía no se hace en la app.',
    };
  }
  return {
    eyebrow: 'Reserva guardada',
    title: 'Tu pedido quedó reservado.',
    note: 'El cobro todavía no se hace en la app. El estado queda en tu cuenta.',
  };
}

type OrderAttempt = { owner: string; before: string; pickupId: string; items: { productId: string; qty: number }[] };

const ATTEMPT_KEY = 'dlm:attempt:v1';

function readAttempt(): OrderAttempt | null {
  try {
    const raw = window.sessionStorage.getItem(ATTEMPT_KEY);
    return raw ? JSON.parse(raw) as OrderAttempt : null;
  } catch {
    return null;
  }
}

function writeAttempt(attempt: OrderAttempt | null) {
  try {
    if (attempt) window.sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify(attempt));
    else window.sessionStorage.removeItem(ATTEMPT_KEY);
  } catch {
    // sessionStorage may be unavailable
  }
}

async function latestOrder(owner: string) {
  const { data, error } = await neon
    .from('orders')
    .select('id, pickup_id')
    .eq('buyer_user_id', owner)
    .order('created_at', { ascending: false })
    .limit(1);
  const row = ((data ?? []) as { id: string; pickup_id: string }[])[0];
  return { row, error };
}

/** Finds the order an attempt created when its answer never arrived. */
async function findAttemptOrder(attempt: OrderAttempt): Promise<{ id: string; error: { message: string } | null }> {
  const { row, error } = await latestOrder(attempt.owner);
  if (error) return { id: '', error };
  if (!row || row.id === attempt.before || row.pickup_id !== attempt.pickupId) return { id: '', error: null };
  const saved = await loadSavedItems(row.id);
  if (saved.error) return { id: '', error: saved.error };
  const same = saved.items.length === attempt.items.length
    && attempt.items.every(item => saved.items.some(line => line.id === item.productId && line.qty === item.qty));
  return { id: same ? row.id : '', error: null };
}

function matchesAttempt(attempt: OrderAttempt, cart: { productId: string; qty: number }[]): boolean {
  // Stock may have dropped since, so a smaller cart of the same products still counts.
  return cart.length > 0
    && cart.every(line => attempt.items.some(item => item.productId === line.productId && line.qty <= item.qty));
}

export function CheckoutPage() {
  const { lines, emptiedInOtherTab, refill, setQty, remove, subtotal, clear } = useCart();
  const { getProductById, getFarmBySlug, pickupPoints, reload } = useCatalog();
  const { profile, userId, loading: sessionLoading, sessionError, saveProfile, ensureSession } = useProfile();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const requestedPickup = params.get('punto') ?? '';
  const requestedTip = params.has('aporte') ? Number(params.get('aporte')) : readTipChoice();
  const tip = TIP_OPTIONS.includes(requestedTip) ? requestedTip : 0;
  useEffect(() => {
    if (params.has('aporte') && lines.length > 0) saveTipChoice(tip);
  }, [params, tip, lines.length]);
  const reservationRequested = params.has('reserva');
  const requestedReservation = params.get('reserva') ?? '';
  const reservationId = ORDER_ID.test(requestedReservation) ? requestedReservation : '';
  const [lastConfirmedId, setConfirmedId] = useState<string | null>(null);
  // The confirmation only belongs to its own address.
  const confirmedId = lastConfirmedId && lastConfirmedId === reservationId ? lastConfirmedId : null;
  useEffect(() => {
    if (lastConfirmedId && lastConfirmedId !== reservationId) setConfirmedId(null);
  }, [lastConfirmedId, reservationId]);
  const [confirmedItems, setConfirmedItems] = useState<SavedItem[]>([]);
  const [confirmedTip, setConfirmedTip] = useState(0);
  const [confirmedTotal, setConfirmedTotal] = useState(0);
  const [confirmedAt, setConfirmedAt] = useState('');
  const [confirmedPickupId, setConfirmedPickupId] = useState('');
  const [confirmedPhone, setConfirmedPhone] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reorderNote, setReorderNote] = useState<string | null>(null);
  const [savedOrder, setSavedOrder] = useState<SavedOrder | null>(null);
  const [savedItems, setSavedItems] = useState<SavedItem[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedMissing, setSavedMissing] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [savedRetry, setSavedRetry] = useState(0);
  const [openReservationChecked, setOpenReservationChecked] = useState(false);
  const [openReservationId, setOpenReservationId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cappedPatio, setCappedPatio] = useState<{ text: string; ids: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState('');
  const needsPhone = profile?.type === 'consumidor' && !isValidPhone(profile.phone);
  const cartWasFilled = useRef(false);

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
    saveTipChoice(aporte);
    if (aporte > 0) query.set('aporte', String(aporte));
    setParams(query, { replace: true });
  };

  useEffect(() => {
    if (pickupFromQuery) savePickupChoice(pickupFromQuery);
  }, [pickupFromQuery]);

  const total = subtotal + tip;
  const pickupPoint = pickupPoints.find(p => p.id === selectedPickup);
  const reservationReturn = reservationId ? `/checkout?reserva=${reservationId}` : checkoutReturn;
  const viewingReservation = Boolean(confirmedId) || reservationRequested;
  if (viewingReservation) cartWasFilled.current = false;
  else if (lines.length > 0) cartWasFilled.current = true;
  // Un punto en la URL es el arranque de otro pedido. No tape esa elección con la reserva abierta.
  // Si el carrito se vació en esta pantalla, quédate en el carrito vacío.
  // Si otra pestaña lo vació, probablemente acaba de reservar: muestra esa reserva.
  const followReservation = cartWasFilled.current ? emptiedInOtherTab : !pickupFromQuery;
  const shownOrderId = confirmedId ?? (savedOrder?.id === reservationId ? savedOrder.id : '');
  const shownStatus = savedOrder?.status ?? (confirmedId ? 'reservado' : '');
  const shownTip = savedOrder ? Number(savedOrder.tip) : confirmedTip;
  const shownTotal = savedOrder ? Number(savedOrder.total) : confirmedTotal;
  const shownCreatedAt = savedOrder?.createdAt || confirmedAt;
  const shownPickupId = savedOrder?.pickupId || confirmedPickupId || selectedPickup;
  const shownPhone = savedOrder?.buyerPhone || confirmedPhone;
  const shownPickup = pickupPoints.find(point => point.id === shownPickupId);
  const shownItems = savedItems.length > 0 ? savedItems : confirmedItems;
  const copy = reservationCopy(shownStatus);
  const canCancel = canCancelReservation(shownStatus, shownItems.map(item => item.fulfillmentStatus));

  useEffect(() => {
    if (shownOrderId) window.scrollTo({ top: 0 });
  }, [shownOrderId]);

  useEffect(() => {
    if (!viewingReservation && lineItems.length === 0) window.scrollTo({ top: 0 });
  }, [viewingReservation, lineItems.length]);

  useEffect(() => {
    setOpenReservationChecked(false);
    if (viewingReservation || lineItems.length > 0 || sessionLoading) return;
    if (!userId || profile?.type !== 'consumidor') {
      setOpenReservationId('');
      return;
    }
    let cancelled = false;
    void neon
      .from('orders')
      .select('id')
      .eq('buyer_user_id', userId)
      .in('status', ['reservado', 'empacado'])
      .order('created_at', { ascending: false })
      .limit(1)
      .then(({ data, error: orderError }) => {
        if (cancelled) return;
        const id = !orderError ? ((data ?? []) as { id: string }[])[0]?.id : undefined;
        setOpenReservationId(id ?? '');
        if (id && followReservation) {
          cartWasFilled.current = false;
          setParams({ reserva: id }, { replace: true });
        } else setOpenReservationChecked(true);
      });
    return () => { cancelled = true; };
  }, [viewingReservation, lineItems.length, sessionLoading, userId, profile?.type, followReservation, setParams]);

  useEffect(() => {
    setCancelError(null);
    setReorderNote(null);
  }, [reservationId]);

  useEffect(() => {
    setSavedError(null);
    if (!reservationRequested) {
      setSavedOrder(null);
      setSavedItems([]);
      setSavedMissing(false);
      setSavedLoading(false);
      return;
    }
    if (!reservationId) {
      setSavedOrder(null);
      setSavedItems([]);
      setSavedMissing(true);
      setSavedLoading(false);
      return;
    }
    if (confirmedId === reservationId) {
      setSavedLoading(false);
      setSavedMissing(false);
      return;
    }
    if (sessionLoading) {
      setSavedLoading(true);
      return;
    }
    if (!userId) {
      setSavedLoading(false);
      setSavedMissing(false);
      setSavedOrder(null);
      setSavedItems([]);
      return;
    }
    let cancelled = false;
    setSavedLoading(true);
    setSavedMissing(false);
    void (async () => {
      const { data, error: orderError } = await neon
        .from('orders')
        .select('id, status, tip, total, created_at, pickup_id, buyer_user_id, buyer_phone')
        .eq('id', reservationId)
        .maybeSingle();
      if (cancelled) return;
      const fail = (loadError: { message: string }) => {
        const message = authErrorMessage(loadError);
        setSavedOrder(null);
        setSavedItems([]);
        setSavedError(message !== loadError.message ? message : 'Inténtalo de nuevo en un momento.');
        setSavedLoading(false);
      };
      if (orderError) {
        fail(orderError);
        return;
      }
      const row = data as { id: string; status: string; tip: number; total: number; created_at: string; pickup_id: string; buyer_user_id: string; buyer_phone?: string } | null;
      if (!row || row.buyer_user_id !== userId) {
        setSavedOrder(null);
        setSavedItems([]);
        setSavedMissing(true);
        setSavedLoading(false);
        return;
      }
      const itemResult = await loadSavedItems(reservationId);
      if (cancelled) return;
      if (itemResult.error) {
        fail(itemResult.error);
        return;
      }
      setSavedOrder({
        id: row.id,
        status: row.status,
        tip: Number(row.tip),
        total: Number(row.total),
        createdAt: row.created_at,
        pickupId: row.pickup_id,
        buyerPhone: row.buyer_phone ?? '',
      });
      setSavedItems(itemResult.items);
      setSavedMissing(false);
      setSavedLoading(false);
    })();
    return () => { cancelled = true; };
  }, [reservationRequested, reservationId, confirmedId, sessionLoading, userId, savedRetry]);

  const reservationIdRef = useRef(reservationId);
  reservationIdRef.current = reservationId;
  const refreshReservation = async (orderId?: string) => {
    const id = orderId ?? confirmedId ?? reservationId;
    if (!id || !userId || sessionLoading) return null;
    const { data, error: orderError } = await neon
      .from('orders')
      .select('id, status, tip, total, created_at, pickup_id, buyer_user_id, buyer_phone')
      .eq('id', id)
      .maybeSingle();
    const row = data as { id: string; status: string; tip: number; total: number; created_at: string; pickup_id: string; buyer_user_id: string; buyer_phone?: string } | null;
    if (orderError || !row || row.buyer_user_id !== userId) return null;
    const itemResult = await loadSavedItems(id);
    if (itemResult.error || reservationIdRef.current !== id) return null;
    const nextItems = itemResult.items;
    setSavedOrder({
      id: row.id,
      status: row.status,
      tip: Number(row.tip),
      total: Number(row.total),
      createdAt: row.created_at,
      pickupId: row.pickup_id,
      buyerPhone: row.buyer_phone ?? '',
    });
    setSavedItems(nextItems);
    setSavedError(null);
    return { status: row.status, items: nextItems.map(item => item.fulfillmentStatus) };
  };

  useRefreshOnVisible(() => { void refreshReservation(); }, Boolean(userId && (confirmedId || reservationId)));
  useRefreshWhileVisible(() => { void refreshReservation(); }, Boolean(userId && (confirmedId || reservationId)));
  const refreshReservationRef = useRef(refreshReservation);
  refreshReservationRef.current = refreshReservation;
  useEffect(() => subscribeOrderChanged(() => { void refreshReservationRef.current(); }), []);

  useEffect(() => {
    if (!userId || profile?.type !== 'consumidor' || isValidPhone(profile.phone)) return;
    const draft = readPhoneDraft(userId);
    setPhone(current => current || draft || profile.phone);
  }, [userId, profile]);
  useEffect(() => {
    if (!userId || profile?.type !== 'consumidor' || isValidPhone(profile.phone) || !phone.trim()) return;
    savePhoneDraft(userId, phone);
  }, [userId, profile, phone]);

  const checkPendingAttempt = async () => {
    const pending = readAttempt();
    if (!pending || !userId || pending.owner !== userId || viewingReservation) return;
    const found = await findAttemptOrder(pending);
    if (found.error || !readAttempt()) return;
    writeAttempt(null);
    if (!found.id) return;
    setError(null);
    setParams({ reserva: found.id }, { replace: true });
    if (matchesAttempt(pending, lines)) clear();
    announceOrderChanged();
    void reload();
  };
  const checkPendingRef = useRef(checkPendingAttempt);
  checkPendingRef.current = checkPendingAttempt;
  const runPendingCheck = () => {
    if (!readAttempt()) return;
    const run = () => checkPendingRef.current();
    if (navigator.locks?.request) void navigator.locks.request('dlm-place-order', run);
    else void run();
  };
  useEffect(() => { runPendingCheck(); }, [userId]);
  useRefreshOnVisible(runPendingCheck, Boolean(userId));

  const reserve = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    if (!(await ensureSession())) {
      setBusy(false);
      setError('Tu sesión terminó. Entra otra vez para reservar.');
      return;
    }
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
        if (userId) clearPhoneDraft(userId);
      } catch (err) {
        setBusy(false);
        setError(authErrorMessage(err) || 'No se pudo guardar el teléfono.');
        return;
      }
    }
    const place = async () => {
      const stored = readStoredCart(lines);
      const sameCart = stored.length === lines.length
        && lines.every(line => stored.some(item => item.productId === line.productId && item.qty === line.qty));
      if (stored.length === 0) {
        clear();
        if (userId) {
          const { data } = await neon
            .from('orders')
            .select('id')
            .eq('buyer_user_id', userId)
            .in('status', ['reservado', 'empacado'])
            .order('created_at', { ascending: false })
            .limit(1);
          const id = ((data ?? []) as { id: string }[])[0]?.id;
          if (id) {
            setParams({ reserva: id }, { replace: true });
            return;
          }
        }
        setError('El carrito ya no tiene productos.');
        return;
      }
      if (!sameCart) {
        setError('El carrito cambió. Revísalo antes de reservar.');
        return;
      }
      const owner = userId ?? '';
      const recover = (orderId: string, done: OrderAttempt) => {
        writeAttempt(null);
        setParams({ reserva: orderId }, { replace: true });
        if (matchesAttempt(done, lines)) clear();
        announceOrderChanged();
        void reload();
      };
      const pending = readAttempt();
      if (pending && pending.owner === owner) {
        const found = await findAttemptOrder(pending);
        if (found.error) {
          setError(authErrorMessage(found.error));
          return;
        }
        if (found.id) {
          recover(found.id, pending);
          return;
        }
        writeAttempt(null);
      }
      // The order is priced by the database, so confirm the prices on screen are still current.
      const { data: priceRows, error: priceError } = await neon
        .from('products')
        .select('id, base_price, price_multiplier')
        .in('id', lineItems.map(({ product }) => product.id));
      if (priceError) {
        setError(authErrorMessage(priceError));
        return;
      }
      const currentPrices = new Map(((priceRows ?? []) as { id: string; base_price: number; price_multiplier: number }[])
        .map(row => [row.id, Math.round(Number(row.base_price) * Number(row.price_multiplier) * 100) / 100]));
      if (lineItems.some(({ product }) => currentPrices.has(product.id) && currentPrices.get(product.id) !== effectivePrice(product))) {
        await reload();
        setError('Cambió el precio de un producto. Revisa el total antes de reservar otra vez.');
        return;
      }
      const previous = await latestOrder(owner);
      if (previous.error) {
        setError(authErrorMessage(previous.error));
        return;
      }
      const attempt: OrderAttempt = {
        owner,
        before: previous.row?.id ?? '',
        pickupId: selectedPickup,
        items: lineItems.map(({ line }) => ({ productId: line.productId, qty: line.qty })),
      };
      const { data, error: rpcError } = await neon.rpc('place_order', {
        p_pickup_id: selectedPickup,
        p_tip: tip,
        p_items: attempt.items,
      });
      if (rpcError) {
        // Without a clear answer from the database, the order may still have been saved.
        if (rpcError.code !== 'P0001') {
          const found = await findAttemptOrder(attempt);
          if (found.id) {
            recover(found.id, attempt);
            return;
          }
          if (found.error) {
            writeAttempt(attempt);
            setError('No pudimos confirmar si la reserva se guardó. Vuelve a intentarlo cuando tengas conexión; no la duplicaremos.');
            return;
          }
        }
        const message = rpcError.message.replace(/\s+\.$/, '.');
        const harvestChanged = /No hay suficiente|ya no está disponible|no está activa/.test(message);
        if (harvestChanged) {
          await reload();
          setError('La cosecha cambió. Revisa el carrito antes de reservar otra vez.');
          return;
        }
        const capped = /^El patio de (.+) llegó al tope de (\$\d+) este mes\.$/.exec(message);
        if (capped) {
          const fromPatio = lineItems.filter(({ product }) => getFarmBySlug(product.farmSlug)?.name === capped[1]);
          const next = fromPatio.length < lineItems.length
            ? 'Quita sus productos del carrito para reservar el resto.'
            : 'Escoge productos de otra finca.';
          const text = `${capped[1]} llegó a su tope de ${capped[2]} este mes. ${next}`;
          setCappedPatio({ text, ids: fromPatio.map(({ product }) => product.id) });
          setError(text);
          return;
        }
        setError(authErrorMessage(rpcError));
        return;
      }
      const orderId = typeof data === 'string' ? data : String(data);
      setConfirmedItems(lineItems.map(({ line, product }) => ({
        id: product.id,
        name: product.name,
        farmSlug: product.farmSlug,
        qty: line.qty,
        unitPrice: effectivePrice(product),
        lineTotal: Math.round(effectivePrice(product) * line.qty * 100) / 100,
        fulfillmentStatus: 'reservado',
      })));
      setConfirmedTip(tip);
      setConfirmedTotal(total);
      setConfirmedAt(new Date().toISOString());
      setConfirmedPickupId(selectedPickup);
      setConfirmedPhone(profile?.type === 'consumidor' ? profile.phone : '');
      setCancelError(null);
      setConfirmedId(orderId);
      setParams({ reserva: orderId }, { replace: true });
      clear();
      announceOrderChanged();
      await Promise.all([reload(), refreshReservation(orderId)]);
    };
    try {
      if (navigator.locks?.request) await navigator.locks.request('dlm-place-order', place);
      else await place();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const cancelReservation = async () => {
    if (!shownOrderId || !canCancel) return;
    if (!window.confirm('¿Cancelar esta reserva? El producto vuelve a estar disponible.')) return;
    setCancelError(null);
    setCancelling(true);
    if (!(await ensureSession())) {
      setCancelling(false);
      setCancelError('Tu sesión terminó. Entra otra vez para cancelar.');
      return;
    }
    try {
      const { error: rpcError } = await neon.rpc('set_order_status', { p_order_id: shownOrderId, p_status: 'cancelado' });
      if (rpcError) {
        const latest = await refreshReservation();
        if (latest?.status !== 'cancelado') {
          if (!latest || canCancelReservation(latest.status, latest.items)) {
            setCancelError(authErrorMessage(rpcError) === rpcError.message
              ? 'No se pudo cancelar la reserva.'
              : authErrorMessage(rpcError));
          } else {
            setCancelError(lateCancelNote(latest.status));
          }
          return;
        }
      }
    } catch (err) {
      setCancelError(authErrorMessage(err));
      return;
    } finally {
      setCancelling(false);
    }
    setSavedOrder({
      id: shownOrderId,
      status: 'cancelado',
      tip: shownTip,
      total: shownTotal,
      createdAt: shownCreatedAt || new Date().toISOString(),
      pickupId: shownPickupId,
      buyerPhone: shownPhone,
    });
    if (savedItems.length === 0 && confirmedItems.length > 0) setSavedItems(confirmedItems);
    announceOrderChanged();
    await reload();
  };

  const reorderReservation = () => {
    setReorderNote(null);
    const wanted: { productId: string; qty: number }[] = [];
    let skipped = 0;
    let reduced = 0;
    for (const item of shownItems) {
      const product = getProductById(item.id);
      if (!product || product.stock <= 0) {
        skipped += 1;
        continue;
      }
      const qty = Math.min(Number(item.qty), product.stock);
      if (qty < Number(item.qty)) reduced += 1;
      wanted.push({ productId: item.id, qty });
    }
    if (wanted.length === 0) {
      setReorderNote('Nada de esa reserva está disponible ahora.');
      return;
    }
    refill(wanted, skipped > 0 || reduced > 0
      ? 'Pusimos en el carrito lo que sigue disponible. Revisa las cantidades antes de reservar.'
      : undefined);
    setConfirmedId(null);
    setConfirmedItems([]);
    setSavedOrder(null);
    setSavedItems([]);
    setSavedMissing(false);
    navigate('/checkout');
    window.scrollTo({ top: 0 });
  };

  const checkingOpenReservation = Boolean(userId) && profile?.type === 'consumidor'
    && followReservation && !openReservationChecked;

  if (!sessionLoading && !userId && sessionError) return <SessionCheckStatus eyebrow="Reservar" />;

  return (
    <CatalogStatus eyebrow="Reservar">
      {viewingReservation ? (
        shownOrderId && (confirmedId || savedOrder) ? (
        <section className="container page-hero" style={{ maxWidth: 640 }}>
          <div className="eyebrow" style={{ color: shownStatus === 'cancelado' ? 'var(--tierra)' : 'var(--cosecha-deep)' }}>{copy.eyebrow}</div>
          <h1>{copy.title}</h1>
          <p style={{ margin: '0 0 8px', color: 'var(--ink-soft)' }}>
            Reserva {shownOrderId.slice(0, 8)}
            {shownCreatedAt ? ` · ${formatOrderDate(shownCreatedAt, true)}` : ''}
            {shownTotal > 0 ? ` · $${shownTotal.toFixed(2)}` : ''}
            {shownStatus ? ` · ${labelOrderStatus(shownStatus)}` : ''}
          </p>
          <p className="lede">
            Recoges en{' '}
            {shownPickup
              ? <Link to={`/mapa?punto=${shownPickup.id}`} className="pickup-map-link">{shownPickup.name}</Link>
              : 'el punto elegido'}
            {shownPickup ? ` · ${shownPickup.street} · ${formatSchedule(shownPickup.schedule)} · ${pickupTodayLabel(shownPickup.schedule)}` : ''}.
            {shownPickup && shownStatus !== 'cancelado' && shownStatus !== 'recogido' ? ` Próximo recogido: ${formatPickupWhen(shownPickup.schedule)}. ` : ' '}
            {copy.note}
          </p>
          {shownPickup && shownStatus !== 'cancelado' && <PickupDirectionsLink point={shownPickup} />}
          {isValidPhone(shownPhone) && (
            <p style={{ margin: '8px 0 0', color: 'var(--ink-soft)' }}>
              La finca tiene este teléfono para el recogido:{' '}
              <a href={`tel:${shownPhone.replace(/[^\d+]/g, '')}`} className="text-link" style={{ display: 'inline-flex' }}>
                {formatPhone(shownPhone)}
              </a>
            </p>
          )}
          {shownStatus && shownStatus !== 'cancelado' && (
            <div className="order-steps" aria-label="Estado del pedido">
              {orderSteps.map(step => {
                const currentIndex = orderSteps.indexOf(shownStatus as typeof orderSteps[number]);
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
          {shownItems.length > 0 && (
            <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
              {shownItems.map(item => {
                const farm = getFarmBySlug(item.farmSlug);
                const unit = getProductById(item.id)?.unit;
                return (
                  <div key={item.id} style={{ color: 'var(--ink-soft)', overflowWrap: 'anywhere' }}>
                    <div>
                      {unit
                        ? <Link to={`/finca/${item.farmSlug}#producto-${item.id}`} className="dest-link">{item.name}</Link>
                        : item.name}
                      {' · '}
                      {unit ? formatQty(item.qty, unit) : String(item.qty)}
                      {shownStatus !== 'cancelado' ? ` · ${labelOrderStatus(item.fulfillmentStatus)}` : ''}
                    </div>
                    <div style={{ fontSize: 14 }}>
                      {`$${item.unitPrice.toFixed(2)}${unit ? `/${priceUnitLabel(unit)}` : ''} · $${item.lineTotal.toFixed(2)}`}
                    </div>
                    {!unit && <div style={{ fontSize: 14, color: 'var(--muted)' }}>Ya no está en el mercado</div>}
                    <div>
                      {farm
                        ? <Link to={`/finca/${farm.slug}`} className="dest-link">{farm.name}</Link>
                        : 'Finca ya no está en el mercado'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {shownTip > 0 && (
            <p style={{ marginTop: 8, color: 'var(--ink-soft)' }}>
              Incluye ${shownTip.toFixed(2)} de aporte al agricultor.
            </p>
          )}
          {orderChargeNote(shownStatus) && (
            <p style={{ marginTop: 8, color: 'var(--ink-soft)' }}>{orderChargeNote(shownStatus)}</p>
          )}
          {shownStatus === 'reservado' && !canCancel && !cancelError && (
            <p style={{ marginTop: 8, color: 'var(--ink-soft)' }}>
              Una finca ya empezó a preparar el pedido. Ya no se puede cancelar.
            </p>
          )}
          {cancelError && shownStatus !== 'cancelado' && (
            <p role="alert" style={{ color: 'var(--tierra)' }}>{canCancel ? cancelError : lateCancelNote(shownStatus)}</p>
          )}
          {reorderNote && <p role="status" style={{ color: 'var(--savia)' }}>{reorderNote}</p>}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 24 }}>
            <Link to="/mercado" className="btn btn-primary">Volver al mercado</Link>
            {shownItems.length > 0 && (
              <button type="button" className="btn btn-ghost" onClick={reorderReservation}>
                Pedir otra vez
              </button>
            )}
            <Link to="/cuenta" className="btn btn-ghost">Ver mis reservas</Link>
            {canCancel && (
              <button type="button" className="btn btn-ghost" disabled={cancelling} onClick={() => void cancelReservation()}>
                {cancelling ? 'Cancelando…' : 'Cancelar reserva'}
              </button>
            )}
          </div>
        </section>
        ) : (
          <section className="container page-hero" style={{ maxWidth: 640 }}>
            {reservationRequested && !reservationId ? (
              <>
                <div className="eyebrow">Reservar</div>
                <h1>No encontramos esa reserva.</h1>
                <p className="lede">Puede que el enlace esté incompleto, o que la reserva sea de otra cuenta.</p>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 24 }}>
                  <Link to="/cuenta" className="btn btn-primary">Ver mis reservas</Link>
                  <Link to="/mercado" className="btn btn-ghost">Ir al mercado</Link>
                </div>
              </>
            ) : sessionLoading || savedLoading ? (
              <>
                <div className="eyebrow">Reservar</div>
                <h1>Cargando tu reserva…</h1>
                <p className="lede">Un momento.</p>
              </>
            ) : !userId ? (
              <>
                <div className="eyebrow">Reservar</div>
                <h1>Entra para ver tu reserva.</h1>
                <p className="lede">Esta confirmación queda en tu cuenta. Entra con el mismo correo y te la mostramos otra vez.</p>
                <Link to={loginHref(reservationReturn)} className="btn btn-primary" style={{ marginTop: 24, minHeight: 44 }}>
                  Entrar
                </Link>
              </>
            ) : savedError ? (
              <>
                <div className="eyebrow">Reservar</div>
                <h1>No pudimos cargar tu reserva.</h1>
                <p className="lede">{savedError}</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ marginTop: 24, minHeight: 44 }}
                  onClick={() => setSavedRetry(count => count + 1)}
                >
                  Intentar de nuevo
                </button>
              </>
            ) : (
              <>
                <div className="eyebrow">Reservar</div>
                <h1>No encontramos esa reserva.</h1>
                <p className="lede">Puede que el enlace esté incompleto, o que la reserva sea de otra cuenta.</p>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 24 }}>
                  <Link to="/cuenta" className="btn btn-primary">Ver mis reservas</Link>
                  <Link to="/mercado" className="btn btn-ghost">Ir al mercado</Link>
                </div>
              </>
            )}
          </section>
        )
      ) : lineItems.length === 0 ? (
        sessionLoading || checkingOpenReservation ? (
          <section className="container page-hero" style={{ maxWidth: 640 }}>
            <div className="eyebrow">Reservar</div>
            <h1>{sessionLoading ? 'Cargando tu cuenta…' : 'Cargando tu reserva…'}</h1>
            <p className="lede">Un momento.</p>
          </section>
        ) : (
        <section className="container page-hero" style={{ maxWidth: 640 }}>
          <div className="eyebrow">{sessionEndedNotice() ? 'Sesión' : 'Carrito vacío'}</div>
          <h1>{sessionEndedNotice() ? 'Tu sesión terminó.' : 'Aún no hay nada en tu carrito.'}</h1>
          <p className="lede">
            {sessionEndedNotice()
              ? 'Entra otra vez para reservar. El carrito de esta sesión se vació.'
              : (pickupFromQuery || storedPickup) && pickupPoint
                ? `El punto elegido es ${pickupPoint.name} · ${pickupPoint.town}. Añade producto en el mercado y vuelve a reservar.`
                : 'Explora el mercado y añade producto fresco — luego vuelves aquí a reservar.'}
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 24 }}>
            {sessionEndedNotice() ? (
              <Link to="/entrar?siguiente=%2Fmercado" className="btn btn-primary">
                Entrar {Icons.arrow(16, '#F7F1E3')}
              </Link>
            ) : (
            <Link to="/mercado" className="btn btn-primary">
              Ir al mercado {Icons.arrow(16, '#F7F1E3')}
            </Link>
            )}
            {openReservationId ? (
              <Link to={`/checkout?reserva=${openReservationId}`} className="btn btn-ghost">Ver mi reserva</Link>
            ) : profile?.type === 'consumidor' ? (
              <Link to="/cuenta" className="btn btn-ghost">Ver mis reservas</Link>
            ) : null}
          </div>
        </section>
        )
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
                  disabled={busy}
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
                        {line.qty >= product.stock && (
                          <div style={{ fontSize: 12, color: 'var(--tierra)', marginTop: 2 }}>Es todo lo que queda disponible.</div>
                        )}
                        <div className="checkout-line-actions">
                          <button type="button" className="qty-btn" disabled={busy} onClick={() => setQty(line.productId, line.qty - 1)} aria-label={`Quitar ${stepUnitPhrase(product.unit)} de ${product.name}`}>
                            {Icons.minus(16, '#225A40')}
                          </button>
                          <span className="qty-value" aria-live="polite">{formatQty(line.qty, product.unit)}</span>
                          <button
                            type="button"
                            className="qty-btn"
                            onClick={() => setQty(line.productId, line.qty + 1)}
                            aria-label={`Añadir ${stepUnitPhrase(product.unit)} de ${product.name}`}
                            disabled={busy || (product.stock != null && line.qty >= product.stock)}
                            style={{ opacity: product.stock != null && line.qty >= product.stock ? 0.45 : 1 }}
                          >
                            {Icons.plus(16, '#225A40')}
                          </button>
                          <button type="button" className="checkout-remove" disabled={busy} aria-label={`Quitar ${product.name} del carrito`} onClick={() => remove(line.productId)}>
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
                    disabled={busy}
                    onChange={e => setCheckoutChoice({ punto: e.target.value })}
                  >
                    <option value="" disabled>Escoge un punto</option>
                    <PickupOptions points={pickupPoints} />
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
              <h2 id="checkout-tip" className="section-title" style={{ marginBottom: 16 }}>Aporte al agricultor</h2>
              <div className="card card-pad" style={{ padding: 16 }}>
                <p style={{ fontSize: 13, color: 'var(--muted)', margin: '0 0 12px' }}>
                  Suma directa al agricultor. Se anota en la reserva. El cobro todavía no se hace en la app.
                </p>
                <div role="group" aria-labelledby="checkout-tip" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {TIP_OPTIONS.map(t => (
                    <button
                      key={t}
                      type="button"
                      disabled={busy}
                      aria-pressed={tip === t}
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

              {error && !(cappedPatio?.text === error && cappedPatio.ids.length > 0
                && !lines.some(line => cappedPatio.ids.includes(line.productId))) && (
                <p role="alert" style={{ color: 'var(--tierra)' }}>{error}</p>
              )}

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
                      disabled={busy}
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
