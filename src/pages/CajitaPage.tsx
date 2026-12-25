import { useEffect, useRef, useState } from 'react';
import { LeafMark, Icons, ProduceGlyph, type ProduceKind } from '../components/primitives';
import { useCatalog } from '../catalog/CatalogContext';
import { CatalogStatus } from '../components/CatalogStatus';
import { useProfile } from '../auth/ProfileContext';
import { neon } from '../lib/neon';
import { formatCajitaSaturday } from '../lib/cajita';
import { loginHref } from '../lib/returnTo';
import { pickupTodayLabel } from '../lib/pickup';
import { Link, useSearchParams } from 'react-router-dom';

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

const sample: { kind: ProduceKind; n: string; q: string }[] = [
  { kind: 'aguacate', n: 'Aguacate', q: '3 u' },
  { kind: 'platano',  n: 'Plátano',  q: '6 u' },
  { kind: 'yautia',   n: 'Yautía',   q: '2 lb' },
  { kind: 'lechuga',  n: 'Lechuga',  q: '1 u' },
  { kind: 'tomate',   n: 'Tomate',   q: '1.5 lb' },
  { kind: 'calabaza', n: 'Calabaza', q: '1 u' },
];

export function CajitaPage() {
  const { pickupPoints } = useCatalog();
  const { profile, userId } = useProfile();
  const [params] = useSearchParams();
  const requestedPickup = params.get('punto') ?? '';
  const [size, setSize] = useState<'pareja' | 'familia' | 'comunidad'>('familia');
  const [pickup, setPickup] = useState('');
  const [email, setEmail] = useState(profile?.email ?? '');
  const [name, setName] = useState(profile?.name ?? '');
  const [reservation, setReservation] = useState<CajitaReservation | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingReservation, setLoadingReservation] = useState(Boolean(userId));
  const sizeChosen = useRef(false);

  const profilePickup = profile?.type === 'consumidor' ? profile.pickupId : '';
  const pickupFromMap = pickupPoints.some(point => point.id === requestedPickup) ? requestedPickup : '';
  const selectedPickup = pickup || pickupFromMap || profilePickup || pickupPoints[0]?.id || '';

  useEffect(() => {
    if (!profile) return;
    setName(current => current || profile.name);
    setEmail(current => current || profile.email);
    if (profile.type === 'consumidor' && !reservation && !sizeChosen.current) {
      setSize(sizeForHousehold(profile.householdSize));
    }
  }, [profile, reservation]);

  useEffect(() => {
    if (!userId) {
      setReservation(null);
      setLoadingReservation(false);
      return;
    }
    let cancelled = false;
    setLoadingReservation(true);
    void neon
      .from('cajita_reservations')
      .select('id, size, pickup_id, status')
      .eq('user_id', userId)
      .neq('status', 'cancelada')
      .order('created_at', { ascending: false })
      .limit(1)
      .then(({ data, error: loadError }) => {
        if (cancelled) return;
        if (loadError) {
          setError('No se pudo cargar tu cajita.');
          setLoadingReservation(false);
          return;
        }
        const row = ((data ?? []) as CajitaReservation[])[0] ?? null;
        setReservation(row);
        if (row) {
          setSize(row.size);
          setPickup(row.pickup_id);
        }
        setLoadingReservation(false);
      });
    return () => { cancelled = true; };
  }, [userId]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!userId) {
      setError('Entra a tu cuenta para reservar la cajita.');
      return;
    }
    if (profile?.type !== 'consumidor') {
      setError('Solo una cuenta de consumidor puede reservar la cajita.');
      return;
    }
    const payload = {
      user_id: userId,
      size,
      pickup_id: selectedPickup,
      name: (profile?.name || name).trim(),
      email: (profile?.email || email).trim(),
      status: 'reservada' as const,
    };
    const query = reservation && reservation.id !== 'nueva'
      ? neon.from('cajita_reservations').update(payload).eq('id', reservation.id).select('id, size, pickup_id, status').single()
      : neon.from('cajita_reservations').insert(payload).select('id, size, pickup_id, status').single();
    const { data, error: saveError } = await query;
    if (saveError || !data) {
      setError(saveError?.message ?? 'No se pudo guardar la cajita.');
      return;
    }
    setReservation(data as CajitaReservation);
    setEditing(false);
    window.scrollTo({ top: 0 });
  };

  const setReservationStatus = async (status: 'reservada' | 'pausada' | 'cancelada') => {
    if (!reservation || reservation.id === 'nueva') return;
    if (status === 'cancelada' && !window.confirm('¿Cancelar la cajita? Puedes reservarla otra vez después.')) return;
    setError(null);
    const { error: updateError } = await neon
      .from('cajita_reservations')
      .update({ status })
      .eq('id', reservation.id);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    if (status === 'cancelada') {
      setReservation(null);
      setEditing(false);
      return;
    }
    setReservation({ ...reservation, status });
  };

  const selected = sizes.find(s => s.id === size)!;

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
            El cobro se define después.
          </p>
        </div>
      </section>

      <section className="container" style={{ marginTop: 48 }}>
        <div className="eyebrow">Ejemplo</div>
        <h2 className="section-title" style={{ marginTop: 6, marginBottom: 24 }}>
          Lo que puede traer una cajita
        </h2>
        <div style={{
          display: 'grid', gap: 16,
          gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
        }}>
          {sample.map((it, i) => (
            <div key={i} className="card card-pad" style={{ textAlign: 'center', padding: '16px 12px' }}>
              <ProduceGlyph kind={it.kind} size={72}/>
              <div style={{ fontSize: 14, fontWeight: 600, marginTop: 10 }}>{it.n}</div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{it.q}</div>
            </div>
          ))}
        </div>
        <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 16 }}>
          La lista de arriba es un ejemplo. El contenido cambia con la cosecha, y todavía no avisamos qué trae cada semana.
        </p>
      </section>

      <section className="container" style={{ marginTop: 64 }}>
        <h2 className="section-title" style={{ marginBottom: 24 }}>Escoge tu tamaño</h2>
        <div style={{
          display: 'grid', gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        }}>
          {sizes.map(s => {
            const active = size === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  sizeChosen.current = true;
                  setSize(s.id);
                }}
                className="card"
                style={{
                  padding: 20,
                  textAlign: 'left',
                  cursor: 'pointer',
                  border: active ? '2px solid var(--savia)' : '1px solid var(--line-soft)',
                  background: active ? '#fff' : '#fff',
                  boxShadow: active ? '0 8px 24px rgba(23,64,45,0.08)' : 'none',
                  transition: 'box-shadow 160ms, border-color 160ms',
                }}
              >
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
                  ${s.price}<span style={{ fontSize: 14, color: 'var(--muted)' }}> /sem</span>
                </div>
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
              {reservation && !editing ? 'Tu cajita' : 'Reserva tu cajita'}
            </h2>
            <p style={{ color: 'var(--ink-soft)', fontSize: 15, lineHeight: 1.6, marginBottom: 24, marginTop: 0 }}>
              {reservation && !editing
                ? reservation.status === 'pausada'
                  ? 'La cajita está pausada. Puedes reanudarla cuando quieras. Todavía no se cobra.'
                  : 'La reserva quedó guardada en tu cuenta. Todavía no se envía un correo ni se cobra.'
                : profile && profile.type !== 'consumidor'
                  ? 'La cajita se reserva con una cuenta de consumidor. Todavía no se cobra.'
                  : `La primera entrega queda para el ${formatCajitaSaturday()}. Después de reservar puedes pausar o cancelar desde aquí. Todavía no se cobra.`}
            </p>

            {loadingReservation ? (
              <div className="card card-pad" style={{ color: 'var(--muted)' }}>Cargando tu cajita…</div>
            ) : reservation && !editing ? (
              <div className="card card-pad" style={{
                background: 'rgba(76, 157, 47, 0.08)',
                border: '1px solid rgba(76, 157, 47, 0.3)',
                borderRadius: 16,
                padding: 24,
              }}>
                <div className="eyebrow" style={{ color: 'var(--cosecha-deep)' }}>
                  {reservation.status === 'pausada' ? 'Pausada' : 'Reservada'}
                </div>
                <div style={{ fontSize: 16, fontWeight: 600, marginTop: 8 }}>
                  Cajita {selected.label} · ${selected.price}/sem
                </div>
                <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginTop: 4 }}>
                  Recogido en {pickupPoints.find(p => p.id === selectedPickup)?.name}
                  {pickupPoints.find(p => p.id === selectedPickup)?.schedule
                    ? ` · ${pickupTodayLabel(pickupPoints.find(p => p.id === selectedPickup)?.schedule ?? '')}`
                    : ''}
                </div>
                {reservation.status !== 'pausada' && (
                  <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginTop: 4 }}>
                    Próxima entrega: {formatCajitaSaturday()}
                  </div>
                )}
                {error && <p style={{ color: 'var(--tierra)' }}>{error}</p>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 20 }}>
                  <button type="button" onClick={() => setEditing(true)} className="btn btn-ghost">
                    Ajustar selección
                  </button>
                  {reservation.status === 'pausada' ? (
                    <button type="button" className="btn btn-primary" onClick={() => void setReservationStatus('reservada')}>
                      Reanudar
                    </button>
                  ) : (
                    <button type="button" className="btn btn-ghost" onClick={() => void setReservationStatus('pausada')}>
                      Pausar
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost" onClick={() => void setReservationStatus('cancelada')}>
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={e => void onSubmit(e)} className="card card-pad" style={{ padding: 16, display: 'grid', gap: 16 }}>
                {userId ? (
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>{name || profile?.name}</div>
                    <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>{email || profile?.email}</div>
                  </div>
                ) : (
                  <>
                    <div className="field">
                      <label className="field-label" htmlFor="cajita-name">Tu nombre</label>
                      <input
                        id="cajita-name"
                        className="field-input"
                        type="text"
                        required
                        autoComplete="name"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        placeholder="Marisol Rivera"
                      />
                    </div>

                    <div className="field">
                      <label className="field-label" htmlFor="cajita-email">Correo</label>
                      <input
                        id="cajita-email"
                        className="field-input"
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="tu@correo.pr"
                      />
                    </div>
                  </>
                )}

                <div className="field">
                  <label className="field-label" htmlFor="cajita-pickup">Punto de recogido</label>
                  <select
                    id="cajita-pickup"
                    className="field-select"
                    value={selectedPickup}
                    onChange={e => setPickup(e.target.value)}
                  >
                    {pickupPoints.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {pickupPoints.find(p => p.id === selectedPickup) && (
                    <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 8 }}>
                      {pickupPoints.find(p => p.id === selectedPickup)?.town}
                      {' · '}
                      {pickupPoints.find(p => p.id === selectedPickup)?.street}
                      {' · '}
                      {pickupPoints.find(p => p.id === selectedPickup)?.schedule}
                      {' · '}
                      {pickupTodayLabel(pickupPoints.find(p => p.id === selectedPickup)?.schedule ?? '')}
                    </div>
                  )}
                </div>

                <div className="split-row" style={{
                  background: 'var(--crema)',
                  borderRadius: 12, padding: 14,
                }}>
                  <div>
                    <div className="eyebrow">Total semanal</div>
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

                {error && <p style={{ color: 'var(--tierra)', margin: 0 }}>{error}</p>}
                {!userId ? (
                  <Link to={loginHref(pickupFromMap ? `/cajita?punto=${pickupFromMap}` : '/cajita')} className="btn btn-primary" style={{ width: '100%' }}>Entra para reservar</Link>
                ) : profile?.type !== 'consumidor' ? (
                  <p style={{ margin: 0 }}>Solo una cuenta de consumidor puede reservar la cajita.</p>
                ) : (
                  <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                    {reservation ? 'Guardar cambios' : 'Reservar mi cajita'} {Icons.arrow(16, '#F7F1E3')}
                  </button>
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
