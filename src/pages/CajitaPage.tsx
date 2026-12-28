import { PickupOptions } from '../components/PickupOptions';
import { useEffect, useRef, useState } from 'react';
import { LeafMark, Icons, ProduceGlyph } from '../components/primitives';
import { useCatalog } from '../catalog/CatalogContext';
import { CatalogStatus } from '../components/CatalogStatus';
import { SessionCheckStatus } from '../components/SessionCheckStatus';
import { useProfile } from '../auth/ProfileContext';
import { authErrorMessage, neon } from '../lib/neon';
import { loginHref, withReturnTo } from '../lib/returnTo';
import { formatPickupWhen, formatSchedule, pickupTodayLabel, readPickupChoice, savePickupChoice } from '../lib/pickup';
import { PickupDirectionsLink } from '../components/PickupDirectionsLink';
import { formatPhone, isValidPhone, PHONE_HINT } from '../lib/phone';
import { clearPhoneDraft, readPhoneDraft, savePhoneDraft } from '../lib/phoneDraft';
import { unitDisplay } from '../data/products';
import { Link, useSearchParams } from 'react-router-dom';
import { useRefreshOnVisible, useRefreshWhileVisible } from '../lib/useRefreshOnVisible';
import { announceCajitaChanged, subscribeCajitaChanged } from '../lib/cajitaSync';
import { readCajitaSize } from '../lib/cajita';

const sizes: { id: 'pareja' | 'familia' | 'comunidad'; label: string; weight: string; price: number; serves: string }[] = [
  { id: 'pareja',    label: 'Pareja',    weight: '6 lb',  price: 28, serves: '2 personas · semana' },
  { id: 'familia',   label: 'Familia',   weight: '12 lb', price: 48, serves: '4 personas · semana' },
  { id: 'comunidad', label: 'Comunidad', weight: '20 lb', price: 78, serves: '6+ personas · semana' },
];

function sizeForHousehold(householdSize: number): 'pareja' | 'familia' | 'comunidad' {
  if (householdSize <= 2) return 'pareja';
  if (householdSize <= 4) return 'familia';
  return 'comunidad';
}

type CajitaReservation = {
  id: string;
  size: 'pareja' | 'familia' | 'comunidad';
  pickup_id: string;
  status: 'reservada' | 'pausada' | 'cancelada';
};

async function keepOneActiveCajita(userId: string): Promise<{ row: CajitaReservation | null; error: string | null }> {
  const { data, error } = await neon
    .from('cajita_reservations')
    .select('id, size, pickup_id, status')
    .eq('user_id', userId)
    .neq('status', 'cancelada')
    .order('created_at', { ascending: true });
  if (error) {
    const message = authErrorMessage(error);
    return { row: null, error: message !== error.message ? message : 'No se pudo cargar tu cajita.' };
  }
  const rows = (data ?? []) as CajitaReservation[];
  const [keep, ...extras] = rows;
  for (const extra of extras) {
    await neon
      .from('cajita_reservations')
      .update({ status: 'cancelada' })
      .eq('id', extra.id)
      .neq('status', 'cancelada');
  }
  return { row: keep ?? null, error: null };
}

export function CajitaPage() {
  const { pickupPoints, products, getFarmBySlug } = useCatalog();
  const published = [...products]
    .filter(product => product.stock > 0)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    .slice(0, 6);
  const { profile, userId, loading: sessionLoading, sessionError, saveProfile, ensureSession } = useProfile();
  const [params, setParams] = useSearchParams();
  const requestedPickup = params.get('punto') ?? '';
  const requestedSize = readCajitaSize(params.get('tamano'));
  const [size, setSize] = useState<'pareja' | 'familia' | 'comunidad'>(requestedSize ?? 'familia');
  const [pickup, setPickup] = useState('');
  const [email, setEmail] = useState(profile?.email ?? '');
  const [name, setName] = useState(profile?.name ?? '');
  const [phone, setPhone] = useState(profile?.type === 'consumidor' ? profile.phone : '');
  const [reservation, setReservation] = useState<CajitaReservation | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingReservation, setLoadingReservation] = useState(Boolean(userId));
  const [savingPhone, setSavingPhone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusChange, setStatusChange] = useState<CajitaReservation['status'] | null>(null);
  const savingRef = useRef(false);
  const sizeChosen = useRef(Boolean(requestedSize));
  const editingRef = useRef(false);
  editingRef.current = editing;
  const reservationLoad = useRef(0);
  const loadedFor = useRef('');

  const profilePickup = profile?.type === 'consumidor' && pickupPoints.some(point => point.id === profile.pickupId) ? profile.pickupId : '';
  const pickupFromMap = pickupPoints.some(point => point.id === requestedPickup) ? requestedPickup : '';
  const storedPickup = pickupPoints.some(point => point.id === readPickupChoice()) ? readPickupChoice() : '';
  const selectedPickup = pickup || pickupFromMap || storedPickup || profilePickup || '';

  useEffect(() => {
    if (pickupFromMap) savePickupChoice(pickupFromMap);
  }, [pickupFromMap]);

  const needsPhone = profile?.type === 'consumidor' && !isValidPhone(profile.phone);
  useEffect(() => {
    if (!userId || !needsPhone) return;
    const draft = readPhoneDraft(userId);
    if (draft) setPhone(current => current || draft);
  }, [userId, needsPhone]);
  useEffect(() => {
    if (!userId || !needsPhone || !phone.trim()) return;
    savePhoneDraft(userId, phone);
  }, [userId, needsPhone, phone]);

  useEffect(() => {
    if (!profile) return;
    setName(current => current || profile.name);
    setEmail(current => current || profile.email);
    if (profile.type === 'consumidor' && !reservation && !sizeChosen.current) {
      setSize(sizeForHousehold(profile.householdSize));
    }
  }, [profile, reservation]);

  const loadReservation = (quiet = false) => {
    if (!userId) {
      setReservation(null);
      setLoadError(null);
      setLoadingReservation(false);
      return;
    }
    const id = ++reservationLoad.current;
    if (!quiet) setLoadingReservation(true);
    void keepOneActiveCajita(userId).then(({ row, error: nextLoadError }) => {
      if (id !== reservationLoad.current) return;
      if (nextLoadError) {
        if (!quiet || loadedFor.current !== userId) setLoadError(nextLoadError);
        setLoadingReservation(false);
        return;
      }
      loadedFor.current = userId;
      setLoadError(null);
      setReservation(row);
      if (row && !editingRef.current) {
        setSize(row.size);
        setPickup(row.pickup_id);
      }
      if (!row && quiet) setEditing(false);
      setLoadingReservation(false);
    });
  };

  useEffect(() => {
    loadReservation();
    return () => { reservationLoad.current += 1; };
  }, [userId]);
  useRefreshOnVisible(() => { loadReservation(true); }, Boolean(userId));
  useRefreshWhileVisible(() => { loadReservation(true); }, Boolean(userId));
  const loadReservationRef = useRef(loadReservation);
  loadReservationRef.current = loadReservation;
  useEffect(() => subscribeCajitaChanged(() => { loadReservationRef.current(true); }), []);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await saveCajita();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const saveCajita = async () => {
    if (!userId) {
      setError('Entra a tu cuenta para reservar la cajita.');
      return;
    }
    if (!(await ensureSession())) {
      setError('Tu sesión terminó. Entra otra vez para reservar la cajita.');
      return;
    }
    if (profile?.type !== 'consumidor') {
      setError('Solo una cuenta de consumidor puede reservar la cajita.');
      return;
    }
    if (!selectedPickup) {
      setError('Escoge un punto de recogido.');
      return;
    }
    if (!isValidPhone(profile.phone)) {
      if (!isValidPhone(phone)) {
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
        setError(authErrorMessage(err) || 'No se pudo guardar el teléfono.');
        return;
      }
    }
    const details = {
      user_id: userId,
      size,
      pickup_id: selectedPickup,
      name: (profile?.name || name).trim(),
      email: (profile?.email || email).trim(),
    };
    const updating = Boolean(reservation && reservation.id !== 'nueva');
    const save = async () => {
      if (!updating) {
        const existingResult = await keepOneActiveCajita(userId);
        if (existingResult.error) {
          setError(existingResult.error.startsWith('No hay conexión') ? existingResult.error : 'No se pudo guardar la cajita.');
          return;
        }
        const existing = existingResult.row;
        if (existing) {
          setReservation(existing);
          setSize(existing.size);
          setPickup(existing.pickup_id);
          setEditing(false);
          setError(existing.status === 'pausada'
            ? 'Ya tienes una cajita. Está pausada.'
            : 'Ya tienes una cajita reservada.');
          announceCajitaChanged();
          requestAnimationFrame(() => {
            document.getElementById('cajita-reserva')?.scrollIntoView({ block: 'start' });
          });
          return;
        }
      }
      const query = updating && reservation
        ? neon.from('cajita_reservations').update(details).eq('id', reservation.id).neq('status', 'cancelada').select('id, size, pickup_id, status').maybeSingle()
        : neon.from('cajita_reservations').insert({ ...details, status: 'reservada' as const }).select('id, size, pickup_id, status').single();
      let { data, error: saveError } = await query;
      if (saveError) {
        // The cajita may have been saved even if its answer was lost.
        const latest = (await keepOneActiveCajita(userId)).row;
        if (latest && latest.size === details.size && latest.pickup_id === details.pickup_id
          && (!updating || latest.id === reservation?.id)) {
          data = latest;
          saveError = null;
        }
      }
      if (saveError || !data) {
        if (reservation && reservation.id !== 'nueva' && !saveError) {
          loadReservation(true);
          setEditing(false);
          setError('Tu cajita ya no está reservada. Puedes reservarla otra vez.');
          return;
        }
        setError(saveError ? authErrorMessage(saveError) : 'No se pudo guardar la cajita.');
        return;
      }
      const kept = updating ? data as CajitaReservation : (await keepOneActiveCajita(userId)).row ?? data as CajitaReservation;
      reservationLoad.current += 1;
      loadedFor.current = userId;
      setLoadingReservation(false);
      setReservation(kept);
      setSize(kept.size);
      setPickup(kept.pickup_id);
      setEditing(false);
      announceCajitaChanged();
      window.scrollTo({ top: 0 });
    };
    if (navigator.locks?.request) await navigator.locks.request('dlm-cajita', save);
    else await save();
  };

  const saveMissingPhone = async () => {
    if (!profile || profile.type !== 'consumidor' || savingPhone) return;
    if (!isValidPhone(phone)) {
      setError(PHONE_HINT);
      return;
    }
    setSavingPhone(true);
    setError(null);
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
      setError(authErrorMessage(err) || 'No se pudo guardar el teléfono.');
    } finally {
      setSavingPhone(false);
    }
  };

  const setReservationStatus = async (status: 'reservada' | 'pausada' | 'cancelada') => {
    if (!reservation || reservation.id === 'nueva' || savingRef.current) return;
    if (status === 'cancelada' && !window.confirm('¿Cancelar la cajita? Puedes reservarla otra vez después.')) return;
    savingRef.current = true;
    setStatusChange(status);
    try {
      await applyReservationStatus(reservation, status);
    } finally {
      savingRef.current = false;
      setStatusChange(null);
    }
  };

  const applyReservationStatus = async (reservation: CajitaReservation, status: 'reservada' | 'pausada' | 'cancelada') => {
    setError(null);
    if (!(await ensureSession())) {
      setError('Tu sesión terminó. Entra otra vez para cambiar la cajita.');
      return;
    }
    let data: { id: string; size: CajitaReservation['size']; pickup_id: string; status: CajitaReservation['status'] } | null = null;
    try {
      const result = await neon
        .from('cajita_reservations')
        .update({ status })
        .eq('id', reservation.id)
        .neq('status', 'cancelada')
        .select('id, size, pickup_id, status')
        .maybeSingle();
      if (result.error) {
        const { data: latest } = await neon
          .from('cajita_reservations')
          .select('id, size, pickup_id, status')
          .eq('id', reservation.id)
          .maybeSingle();
        const row = latest as CajitaReservation | null;
        if (row?.status !== status) {
          setError(authErrorMessage(result.error));
          return;
        }
        data = row;
      } else {
        data = result.data as typeof data;
      }
    } catch (err) {
      setError(authErrorMessage(err));
      return;
    }
    if (!data) {
      loadReservation(true);
      setEditing(false);
      setError('Tu cajita ya no está reservada. Puedes reservarla otra vez.');
      return;
    }
    // Drop any refresh that started before this change.
    reservationLoad.current += 1;
    setLoadingReservation(false);
    if (status === 'cancelada') {
      setReservation(null);
      setEditing(false);
      announceCajitaChanged();
      return;
    }
    setReservation({ ...reservation, status });
    announceCajitaChanged();
  };

  const selected = sizes.find(s => s.id === size)!;
  const sizeLocked = Boolean(reservation) && !editing;
  const shownSize = sizeLocked && reservation ? reservation.size : size;
  const reservedSize = reservation ? sizes.find(s => s.id === reservation.size) ?? selected : selected;
  const selectedPoint = pickupPoints.find(p => p.id === selectedPickup);
  const nextPickup = selectedPoint ? formatPickupWhen(selectedPoint.schedule) : '';
  const returnQuery = new URLSearchParams();
  if (selectedPickup) returnQuery.set('punto', selectedPickup);
  if (requestedSize) returnQuery.set('tamano', requestedSize);
  const cajitaReturn = returnQuery.toString() ? `/cajita?${returnQuery}` : '/cajita';

  if (!sessionLoading && !userId && sessionError) return <SessionCheckStatus eyebrow="Cajita Local" />;

  return (
    <CatalogStatus eyebrow="Cajita Local">
    <>
      <section className="page-hero-dark">
        <div className="deco">
          <LeafMark size={400} color="#F7F1E3"/>
        </div>
        <div className="container" style={{ position: 'relative' }}>
          <div className="eyebrow" style={{ color: 'var(--maduro)' }}>CSA · Cajita Local</div>
          <h1>Reserva la cajita<br/>de la semana.</h1>
          <p>
            Reservas una cajita semanal. El contenido depende de lo que hayan publicado las fincas,
            y todavía no armamos la cajita con productos de fincas específicas.
            El cobro todavía no se hace en la app.
          </p>
        </div>
      </section>

      <section className="container" style={{ marginTop: 48 }}>
        <div className="eyebrow">En el mercado</div>
        <h2 className="section-title" style={{ marginTop: 6, marginBottom: 24 }}>
          Lo que las fincas tienen publicado
        </h2>
        {published.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--muted)' }}>Ahora mismo no hay producto publicado.</p>
        ) : (
          <div style={{
            display: 'grid', gap: 16,
            gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
          }}>
            {published.map(product => {
              const farm = getFarmBySlug(product.farmSlug);
              return (
                <div
                  key={product.id}
                  className="card card-pad"
                  style={{ textAlign: 'center', padding: '16px 12px' }}
                >
                  <Link
                    to={`/finca/${product.farmSlug}#producto-${product.id}`}
                    className="cajita-product-link"
                  >
                    <ProduceGlyph kind={product.kind} size={72}/>
                    <div style={{ fontSize: 14, fontWeight: 600, marginTop: 10 }}>{product.name}</div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                      {product.stock} {unitDisplay(product.unit, product.stock)}
                    </div>
                  </Link>
                  {farm
                    ? <Link to={`/finca/${farm.slug}`} className="dest-link cajita-farm-link">{farm.name}</Link>
                    : <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{product.farmSlug}</div>}
                </div>
              );
            })}
          </div>
        )}
        <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 16 }}>
          Esto es lo que hay publicado ahora. La cajita todavía no se arma con productos de fincas específicas.
          {' '}
          <Link to="/mercado" className="text-link" style={{ color: 'var(--savia)' }}>Ver el mercado</Link>
        </p>
      </section>

      <section className="container" style={{ marginTop: 64 }}>
        <h2 className="section-title" style={{ marginBottom: 8 }}>
          {sizeLocked ? 'Tamaño reservado' : 'Escoge tu tamaño'}
        </h2>
        <p style={{ fontSize: 14, color: 'var(--ink-soft)', margin: '0 0 24px' }}>
          {sizeLocked
            ? 'Este es el tamaño de tu reserva. Para cambiarlo, usa Ajustar selección. Los montos son de referencia y todavía no se cobra.'
            : 'Los montos son de referencia. La reserva se guarda y todavía no se cobra.'}
        </p>
        <div style={{
          display: 'grid', gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        }}>
          {sizes.map(s => {
            const active = shownSize === s.id;
            const cardStyle = {
              padding: 20,
              textAlign: 'left' as const,
              cursor: sizeLocked ? 'default' : 'pointer',
              border: active ? '2px solid var(--savia)' : '1px solid var(--line-soft)',
              background: '#fff',
              boxShadow: active ? '0 8px 24px rgba(23,64,45,0.08)' : 'none',
              transition: 'box-shadow 160ms, border-color 160ms',
            };
            const body = (
              <>
                <div className="eyebrow">{s.weight}</div>
                <div className="serif" style={{
                  fontSize: 26, fontWeight: 500, marginTop: 6,
                  color: active ? 'var(--savia)' : 'var(--ink)',
                }}>
                  {s.label}
                </div>
                <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>{s.serves}</div>
                <div style={{
                  marginTop: 16,
                  fontFamily: 'Fraunces, Georgia, serif',
                  fontSize: 32, fontWeight: 500, color: 'var(--savia)',
                }}>
                  ${s.price}
                </div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
                  Precio de referencia · todavía no se cobra
                </div>
              </>
            );
            if (sizeLocked) {
              return (
                <div
                  key={s.id}
                  className="card"
                  aria-current={active ? 'true' : undefined}
                  style={cardStyle}
                >
                  {body}
                </div>
              );
            }
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={active}
                disabled={saving}
                onClick={() => {
                  sizeChosen.current = true;
                  setSize(s.id);
                  if (!reservation) {
                    // Keep the choice in the address so it survives signing in or reloading.
                    const next = new URLSearchParams(params);
                    next.set('tamano', s.id);
                    setParams(next, { replace: true });
                  }
                }}
                className="card"
                style={cardStyle}
              >
                {body}
              </button>
            );
          })}
        </div>
      </section>

      <section className="container" style={{ marginTop: 56 }}>
        <div style={{
          display: 'grid', gap: 32,
          gridTemplateColumns: 'minmax(0, 1fr)',
        }}>
          <div>
            <h2 className="section-title" style={{ marginBottom: 8 }}>
              {(reservation && !editing) || (loadError && !reservation) ? 'Tu cajita' : 'Reserva tu cajita'}
            </h2>
            <p style={{ color: 'var(--ink-soft)', fontSize: 15, lineHeight: 1.6, marginBottom: 24, marginTop: 0 }}>
              {loadError && !reservation
                ? 'No pudimos ver si ya tienes una cajita reservada.'
                : reservation && !editing
                ? reservation.status === 'pausada'
                  ? 'La cajita está pausada. Puedes reanudarla cuando quieras. Todavía no se cobra.'
                  : 'La reserva quedó guardada en tu cuenta. Todavía no se envía un correo ni se cobra.'
                : profile && profile.type !== 'consumidor'
                  ? 'La cajita se reserva con una cuenta de consumidor. Todavía no se cobra.'
                  : nextPickup
                    ? `El primer recogido queda para el ${nextPickup}. Después de reservar puedes pausar o cancelar desde aquí. Todavía no se cobra.`
                    : 'Escoge un punto de recogido. Después de reservar puedes pausar o cancelar desde aquí. Todavía no se cobra.'}
            </p>

            {loadingReservation ? (
              <div className="card card-pad" style={{ color: 'var(--muted)' }}>Cargando tu cajita…</div>
            ) : loadError && !reservation ? (
              <div>
                <p style={{ color: 'var(--tierra)', marginTop: 0 }}>{loadError}</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ minHeight: 44 }}
                  onClick={() => loadReservation()}
                >
                  Intentar de nuevo
                </button>
              </div>
            ) : reservation && !editing ? (
              <div id="cajita-reserva" className="card card-pad" style={{
                background: 'rgba(76, 157, 47, 0.08)',
                border: '1px solid rgba(76, 157, 47, 0.3)',
                borderRadius: 16,
                padding: 24,
              }}>
                <div className="eyebrow" style={{ color: 'var(--cosecha-deep)' }}>
                  {reservation.status === 'pausada' ? 'Pausada' : 'Reservada'}
                </div>
                <div style={{ fontSize: 16, fontWeight: 600, marginTop: 8 }}>
                  Cajita {reservedSize.label} · ${reservedSize.price} de referencia · sin cobro
                </div>
                <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginTop: 4 }}>
                  Recogido en{' '}
                  {selectedPoint
                    ? <Link to={`/mapa?punto=${selectedPoint.id}`} className="pickup-map-link">{selectedPoint.name}</Link>
                    : 'el punto elegido'}
                  {selectedPoint ? ` · ${selectedPoint.street} · ${selectedPoint.town} · ` : ''}
                  {selectedPoint ? <span style={{ whiteSpace: 'nowrap' }}>{formatSchedule(selectedPoint.schedule)}</span> : null}
                  {selectedPoint ? ` · ${pickupTodayLabel(selectedPoint.schedule)}` : ''}
                </div>
                {selectedPoint && <PickupDirectionsLink point={selectedPoint} />}
                {reservation.status !== 'pausada' && nextPickup && (
                  <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginTop: 4 }}>
                    Próximo recogido: {nextPickup}
                  </div>
                )}
                {profile?.type === 'consumidor' && isValidPhone(profile.phone) && (
                  <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginTop: 4 }}>
                    La finca tiene este teléfono para el recogido:{' '}
                    <a href={`tel:${profile.phone.replace(/[^\d+]/g, '')}`} className="text-link" style={{ display: 'inline-flex' }}>
                      {formatPhone(profile.phone)}
                    </a>
                  </div>
                )}
                {profile?.type === 'consumidor' && !isValidPhone(profile.phone) && (
                  <div className="field" style={{ marginTop: 16 }}>
                    <label className="field-label" htmlFor="cajita-phone-reserva">Teléfono</label>
                    <input
                      id="cajita-phone-reserva"
                      disabled={savingPhone}
                      className="field-input"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={event => setPhone(event.target.value)}
                      placeholder="787-555-0100"
                    />
                    <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--muted)' }}>
                      La finca necesita este teléfono para el recogido. {PHONE_HINT}
                    </p>
                    <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} disabled={savingPhone} onClick={() => void saveMissingPhone()}>
                      {savingPhone ? 'Guardando…' : 'Guardar teléfono'}
                    </button>
                  </div>
                )}
                {error && <p role="alert" style={{ color: 'var(--tierra)' }}>{error}</p>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 20 }}>
                  <button type="button" onClick={() => { setError(null); setEditing(true); }} className="btn btn-ghost" disabled={Boolean(statusChange)}>
                    Ajustar selección
                  </button>
                  {reservation.status === 'pausada' ? (
                    <button type="button" className="btn btn-primary" disabled={Boolean(statusChange)} onClick={() => void setReservationStatus('reservada')}>
                      {statusChange === 'reservada' ? 'Reanudando…' : 'Reanudar'}
                    </button>
                  ) : (
                    <button type="button" className="btn btn-ghost" disabled={Boolean(statusChange)} onClick={() => void setReservationStatus('pausada')}>
                      {statusChange === 'pausada' ? 'Pausando…' : 'Pausar'}
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost" disabled={Boolean(statusChange)} onClick={() => void setReservationStatus('cancelada')}>
                    {statusChange === 'cancelada' ? 'Cancelando…' : 'Cancelar'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={e => void onSubmit(e)} className="card card-pad" style={{ padding: 16, display: 'grid', gap: 16 }}>
                {userId ? (
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>{name || profile?.name}</div>
                    <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2, overflowWrap: 'anywhere' }}>{email || profile?.email}</div>
                    {profile?.type === 'consumidor' && isValidPhone(profile.phone) && (
                      <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>{formatPhone(profile.phone)}</div>
                    )}
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-soft)' }}>
                    Entra a tu cuenta para reservar. El nombre y el correo salen de esa cuenta.
                  </p>
                )}

                {profile?.type === 'consumidor' && !isValidPhone(profile.phone) && (
                  <div className="field">
                    <label className="field-label" htmlFor="cajita-phone">Teléfono</label>
                    <input
                      id="cajita-phone"
                      disabled={saving}
                      className="field-input"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={event => setPhone(event.target.value)}
                      placeholder="787-555-0100"
                    />
                    <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--muted)' }}>{PHONE_HINT}</p>
                  </div>
                )}

                <div className="field">
                  <label className="field-label" htmlFor="cajita-pickup">Punto de recogido</label>
                  <select
                    id="cajita-pickup"
                    className="field-select"
                    value={selectedPickup}
                    required
                    disabled={saving}
                    onChange={e => {
                      setPickup(e.target.value);
                      if (e.target.value) savePickupChoice(e.target.value);
                    }}
                  >
                    <option value="" disabled>Escoge un punto</option>
                    <PickupOptions points={pickupPoints} />
                  </select>
                  {!selectedPoint && (
                    <p style={{ fontSize: 13, color: 'var(--muted)', margin: '8px 0 0' }}>
                      Escoge dónde vas a recoger la cajita.
                    </p>
                  )}
                  {selectedPoint && (
                    <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 8 }}>
                      {selectedPoint.town}
                      {' · '}
                      {selectedPoint.street}
                      {' · '}
                      {formatSchedule(selectedPoint.schedule)}
                      {' · '}
                      {pickupTodayLabel(selectedPoint.schedule)}
                      {nextPickup ? ` · próximo recogido ${nextPickup}` : ''}
                    </div>
                  )}
                  {selectedPoint && <PickupDirectionsLink point={selectedPoint} />}
                </div>

                <div className="split-row" style={{
                  background: 'var(--crema)',
                  borderRadius: 12, padding: 14,
                }}>
                  <div>
                    <div className="eyebrow">Precio de referencia</div>
                    <div style={{
                      fontFamily: 'Fraunces, Georgia, serif',
                      fontSize: 26, fontWeight: 500, color: 'var(--savia)',
                    }}>
                      ${selected.price}
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'right' }}>
                    Cajita {selected.label}<br/>{selected.weight} · {selected.serves}
                  </div>
                </div>

                {error && <p role="alert" style={{ color: 'var(--tierra)', margin: 0 }}>{error}</p>}
                {sessionLoading ? (
                  <p style={{ margin: 0, color: 'var(--muted)' }}>Cargando tu cuenta…</p>
                ) : !userId ? (
                  <>
                    <Link to={loginHref(cajitaReturn)} className="btn btn-primary" style={{ width: '100%' }}>Entra para reservar</Link>
                    <p style={{ margin: 0, fontSize: 13, color: 'var(--muted)' }}>
                      ¿No tienes cuenta? <Link to={withReturnTo('/onboarding/consumidor', cajitaReturn)} className="text-link">Crear una</Link>
                    </p>
                  </>
                ) : !profile ? (
                  <Link to={withReturnTo('/onboarding/consumidor', cajitaReturn)} className="btn btn-primary" style={{ width: '100%' }}>
                    Completa tu cuenta para reservar
                  </Link>
                ) : profile.type !== 'consumidor' ? (
                  <>
                    <p style={{ margin: 0 }}>Para reservar la cajita hace falta una cuenta de consumidor.</p>
                    <Link to="/cuenta" className="btn btn-ghost" style={{ width: '100%' }}>Ir a tu panel</Link>
                  </>
                ) : (
                  <>
                    <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={saving}>
                      {saving ? (reservation ? 'Guardando…' : 'Reservando…') : reservation ? 'Guardar cambios' : 'Reservar mi cajita'} {!saving && Icons.arrow(16, '#F7F1E3')}
                    </button>
                    {reservation && (
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ width: '100%' }}
                        disabled={saving}
                        onClick={() => {
                          setSize(reservation.size);
                          setPickup(reservation.pickup_id);
                          setError(null);
                          setEditing(false);
                        }}
                      >
                        Volver a tu cajita
                      </button>
                    )}
                  </>
                )}
                {(!profile || profile.type === 'consumidor') && (
                  <p className="mono" style={{ fontSize: 11, color: 'var(--muted)', textAlign: 'center', margin: 0 }}>
                    La reserva queda guardada. Todavía no se cobra.
                  </p>
                )}
              </form>
            )}
          </div>
        </div>
      </section>
    </>
    </CatalogStatus>
  );
}
