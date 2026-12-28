import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { LeafMark, Icons, ProduceGlyph } from '../components/primitives';
import { ProductCard } from '../components/ProductCard';
import { categories, effectivePrice } from '../data/products';
import { useCatalog } from '../catalog/CatalogContext';
import { CatalogStatus } from '../components/CatalogStatus';
import { useProfile } from '../auth/ProfileContext';
import type { ProduceKind } from '../components/primitives';
import { formatTodayPR, greetingForNow } from '../lib/returnTo';
import { neon } from '../lib/neon';
import { formatPickupWhen } from '../lib/pickup';
import { labelOrderStatus } from '../lib/orderStatus';
import { labelCajitaSize } from '../lib/cajita';
import { useRefreshOnVisible, useRefreshWhileVisible } from '../lib/useRefreshOnVisible';
import { subscribeCajitaChanged } from '../lib/cajitaSync';
import { subscribeOrderChanged } from '../lib/orderSync';

type OpenOrder = {
  id: string;
  status: string;
  pickup_id: string;
};

type OpenCajita = {
  id: string;
  size: string;
  status: string;
  pickup_id: string;
};

type MarketSort = 'disponible' | 'precio-asc' | 'precio-desc' | 'nombre';

function readKind(value: string | null): ProduceKind | 'all' {
  return categories.some(category => category.kind === value) ? value as ProduceKind : 'all';
}

function readSort(value: string | null): MarketSort {
  if (value === 'precio-asc' || value === 'precio-desc' || value === 'nombre') return value;
  return 'disponible';
}

function foldSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function farmMatchesQuery(farm: { name: string; farmer: string; region: string; barrio: string }, q: string): boolean {
  return [farm.name, farm.farmer, farm.region, farm.barrio].some(value => foldSearch(value).includes(q));
}

export function HomePage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<ProduceKind | 'all'>(() => readKind(params.get('cultivo')));
  const [query, setQuery] = useState(() => params.get('q') ?? '');
  const [sort, setSort] = useState<MarketSort>(() => readSort(params.get('orden')));
  const [organicOnly, setOrganicOnly] = useState(() => params.get('organica') === '1');
  const { profile, userId, loading: sessionLoading, sessionError } = useProfile();
  const isFarmer = profile?.type === 'bonafide' || profile?.type === 'patio';
  const { hash } = useLocation();
  const { products, farms, loading, getPickupById } = useCatalog();
  const [openOrders, setOpenOrders] = useState<OpenOrder[]>([]);
  const [cajita, setCajita] = useState<OpenCajita | null>(null);
  const firstName = profile?.name.split(' ')[0];
  const hello = greetingForNow();
  const greeting = firstName ? `${hello}, ${firstName}.` : `${hello}.`;
  const searchLabel = query.trim();
  const browsing = Boolean(searchLabel) || filter !== 'all' || organicOnly;
  const openOrder = openOrders[0];
  const openPickup = openOrder ? getPickupById(openOrder.pickup_id) : undefined;
  const cajitaPickup = cajita ? getPickupById(cajita.pickup_id) : undefined;

  const loadPickupNotices = () => {
    if (sessionLoading || !userId || profile?.type !== 'consumidor') {
      setOpenOrders([]);
      setCajita(null);
      return;
    }
    void Promise.all([
      neon
        .from('orders')
        .select('id, status, pickup_id')
        .eq('buyer_user_id', userId)
        .in('status', ['reservado', 'empacado'])
        .order('created_at', { ascending: false }),
      neon
        .from('cajita_reservations')
        .select('id, size, status, pickup_id')
        .eq('user_id', userId)
        .in('status', ['reservada', 'pausada'])
        .order('created_at', { ascending: false })
        .limit(1),
    ]).then(([orderResult, cajitaResult]) => {
      // A failed refresh keeps the notices already on screen.
      if (!orderResult.error) setOpenOrders((orderResult.data ?? []) as OpenOrder[]);
      if (!cajitaResult.error) setCajita(((cajitaResult.data ?? []) as OpenCajita[])[0] ?? null);
    });
  };

  useEffect(() => {
    if (sessionLoading || !userId || profile?.type !== 'consumidor') {
      setOpenOrders([]);
      setCajita(null);
      return;
    }
    let cancelled = false;
    void Promise.all([
      neon
        .from('orders')
        .select('id, status, pickup_id')
        .eq('buyer_user_id', userId)
        .in('status', ['reservado', 'empacado'])
        .order('created_at', { ascending: false }),
      neon
        .from('cajita_reservations')
        .select('id, size, status, pickup_id')
        .eq('user_id', userId)
        .in('status', ['reservada', 'pausada'])
        .order('created_at', { ascending: false })
        .limit(1),
    ]).then(([orderResult, cajitaResult]) => {
      if (cancelled) return;
      setOpenOrders(orderResult.error ? [] : ((orderResult.data ?? []) as OpenOrder[]));
      setCajita(cajitaResult.error ? null : (((cajitaResult.data ?? []) as OpenCajita[])[0] ?? null));
    });
    return () => { cancelled = true; };
  }, [sessionLoading, userId, profile?.type]);
  useRefreshOnVisible(loadPickupNotices, Boolean(!sessionLoading && userId && profile?.type === 'consumidor'));
  useRefreshWhileVisible(loadPickupNotices, Boolean(!sessionLoading && userId && profile?.type === 'consumidor'));
  const loadPickupNoticesRef = useRef(loadPickupNotices);
  loadPickupNoticesRef.current = loadPickupNotices;
  useEffect(() => subscribeCajitaChanged(() => { loadPickupNoticesRef.current(); }), []);
  useEffect(() => subscribeOrderChanged(() => { loadPickupNoticesRef.current(); }), []);

  const seenSearch = useRef(params.toString());
  const writtenSearch = useRef<string | null>(null);
  useEffect(() => {
    const current = params.toString();
    if (current !== seenSearch.current) {
      seenSearch.current = current;
      const own = current === writtenSearch.current;
      writtenSearch.current = null;
      // A link or the back button changed the address: show the filters it asks for.
      if (!own) {
        setQuery(params.get('q') ?? '');
        setFilter(readKind(params.get('cultivo')));
        setOrganicOnly(params.get('organica') === '1');
        setSort(readSort(params.get('orden')));
        return;
      }
    }
    const next = new URLSearchParams();
    const trimmed = query.trim();
    if (trimmed) next.set('q', trimmed);
    if (filter !== 'all') next.set('cultivo', filter);
    if (organicOnly) next.set('organica', '1');
    if (sort !== 'disponible') next.set('orden', sort);
    const search = next.toString();
    if (search === current) return;
    writtenSearch.current = search;
    navigate({ pathname: '/mercado', search: search ? `?${search}` : '', hash }, { replace: true });
  }, [query, filter, organicOnly, sort, params, hash, navigate]);

  const filtered = useMemo(() => {
    let list = products;
    if (filter !== 'all') list = list.filter(p => p.kind === filter);
    if (organicOnly) list = list.filter(p => p.organic);
    const q = foldSearch(query.trim());
    if (q) {
      list = list.filter(p => {
        const farm = farms.find(f => f.slug === p.farmSlug);
        return foldSearch(p.name).includes(q)
          || (farm ? farmMatchesQuery(farm, q) : false);
      });
    }
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sort === 'precio-asc') return effectivePrice(a) - effectivePrice(b) || a.name.localeCompare(b.name, 'es');
      if (sort === 'precio-desc') return effectivePrice(b) - effectivePrice(a) || a.name.localeCompare(b.name, 'es');
      if (sort === 'nombre') return a.name.localeCompare(b.name, 'es');
      const available = Number((b.stock ?? 0) > 0) - Number((a.stock ?? 0) > 0);
      return available || a.name.localeCompare(b.name, 'es');
    });
    return sorted;
  }, [filter, query, sort, organicOnly, products, farms]);

  const visibleFarms = useMemo(() => {
    const q = foldSearch(query.trim());
    if (!q) return farms;
    const slugs = new Set(filtered.map(product => product.farmSlug));
    return farms.filter(farm => slugs.has(farm.slug) || farmMatchesQuery(farm, q));
  }, [farms, filtered, query]);

  useEffect(() => {
    if (loading || hash !== '#fincas') return;
    document.getElementById('fincas')?.scrollIntoView({ block: 'start' });
  }, [loading, hash, visibleFarms.length]);

  return (
    <CatalogStatus>
    <>
      <section className={`container page-hero${browsing ? ' is-browsing' : ''}`}>
        <div className="eyebrow">Cosecha · {formatTodayPR()}</div>
        <h1>
          {greeting}<br/>
          {searchLabel
            ? (visibleFarms.length === 0
              ? 'Ninguna finca coincide con esa búsqueda.'
              : `${visibleFarms.length} finca${visibleFarms.length === 1 ? '' : 's'} para “${searchLabel}”.`)
            : `Hoy hay ${farms.length} finca${farms.length === 1 ? '' : 's'} en el mercado.`}
        </h1>
        {!browsing && (
          <>
            <p className="lede">
              Producto publicado por las fincas, directo del agricultor.
              Sin cadenas de supermercado, sin viajes de 4,000 millas, sin intermediarios.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 24 }}>
              {!profile && !sessionLoading && !sessionError && (
                <Link to="/onboarding" className="btn btn-primary">
                  {userId ? 'Completar cuenta' : 'Crear cuenta'} {Icons.arrow(16, '#F7F1E3')}
                </Link>
              )}
              {isFarmer ? (
                <Link to="/cuenta" className="btn btn-primary">
                  Ir a mi panel {Icons.arrow(16, '#F7F1E3')}
                </Link>
              ) : (
                <Link to="/cajita" className={profile ? 'btn btn-primary' : 'btn btn-ghost'}>
                  {cajita ? 'Ver mi cajita' : 'Explorar Cajita Local'}
                  {profile && Icons.arrow(16, '#F7F1E3')}
                </Link>
              )}
              <Link to="/mapa" className="btn btn-ghost">
                Ver puntos de recogido
              </Link>
            </div>
          </>
        )}
      </section>

      {openOrder && (
        <section className="container" style={{ marginBottom: 24 }}>
          <div className="card card-pad">
            <div className="eyebrow">Por recoger</div>
            <p style={{ margin: '8px 0 12px' }}>
              {openOrders.length > 1
                ? `Tienes ${openOrders.length} pedidos por recoger. El más reciente `
                : openOrder.status === 'empacado'
                  ? 'Tu pedido ya está empacado. '
                  : 'Tienes un pedido por recoger. '}
              {openPickup
                ? <>
                    {openOrders.length > 1 ? 'se recoge en ' : 'Recoges en '}
                    <Link to={`/mapa?punto=${openPickup.id}`} className="pickup-map-link">{openPickup.name}</Link>
                    {` · próximo recogido ${formatPickupWhen(openPickup.schedule)}`}
                  </>
                : 'El punto de recogido está en tu reserva'}
              {openOrders.length === 1 ? ` · ${labelOrderStatus(openOrder.status)}.` : '.'}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <Link to={`/checkout?reserva=${openOrder.id}`} className="btn btn-primary">
                Ver reserva
              </Link>
              {openOrders.length > 1 && (
                <Link to="/cuenta" className="btn btn-ghost">Ver mis reservas</Link>
              )}
            </div>
          </div>
        </section>
      )}

      <section className="container" style={{ marginBottom: browsing ? 16 : 32 }}>
        <label className="market-search-box">
          {Icons.search(20, '#6b7a6b')}
          <input
            type="search"
            className="market-search"
            aria-label="Buscar en el mercado"
            placeholder="Buscar yautía, café, Utuado…"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Limpiar búsqueda"
              onClick={() => setQuery('')}
              style={{
                width: 44, height: 44, border: 'none', background: 'transparent',
                color: 'var(--savia)', cursor: 'pointer', flexShrink: 0,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            </button>
          )}
        </label>

        <div className="noscroll" style={{
          display: 'flex', gap: 8, marginTop: 16, overflowX: 'auto', paddingBottom: 4,
        }}>
          <button
            type="button"
            onClick={() => { setFilter('all'); setOrganicOnly(false); }}
            aria-pressed={filter === 'all' && !organicOnly}
            className={`chip ${filter === 'all' && !organicOnly ? 'active' : ''}`}
          >
            Todo
          </button>
          <button
            type="button"
            onClick={() => setOrganicOnly(value => !value)}
            aria-pressed={organicOnly}
            className={`chip ${organicOnly ? 'active' : ''}`}
          >
            Marca orgánica
          </button>
          {categories.map(c => (
            <button
              key={c.kind}
              type="button"
              onClick={() => setFilter(current => current === c.kind ? 'all' : c.kind)}
              aria-pressed={filter === c.kind}
              className={`chip ${filter === c.kind ? 'active' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
            >
              <ProduceGlyph kind={c.kind} size={20}/>
              {c.label}
            </button>
          ))}
        </div>
      </section>

      <section id="productos" className="container" style={{ marginBottom: 56 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
          <div>
            <div className="eyebrow">En el mercado</div>
            <h2 className="section-title">Lo que publicaron las fincas</h2>
          </div>
          <span className="mono market-count" style={{ fontSize: 12, color: 'var(--muted)' }}>
            {filtered.length} producto{filtered.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="field market-sort">
          <label className="field-label" htmlFor="market-sort">Ordenar</label>
          <select
            id="market-sort"
            className="field-select"
            value={sort}
            onChange={event => setSort(event.target.value as typeof sort)}
          >
            <option value="disponible">Disponibles primero</option>
            <option value="precio-asc">Precio: menor a mayor</option>
            <option value="precio-desc">Precio: mayor a menor</option>
            <option value="nombre">Nombre</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <div style={{
            background: '#fff', border: '1px dashed var(--line)',
            borderRadius: 16, padding: 32, textAlign: 'center',
            color: 'var(--muted)',
          }}>
            {products.length === 0 ? 'Ahora mismo no hay producto publicado en el mercado.' : (
              <>
                No hay producto para esa búsqueda — prueba otro cultivo, otro pueblo o limpia el filtro.
                <div style={{ marginTop: 16 }}>
                  <button type="button" className="btn btn-ghost" onClick={() => { setQuery(''); setFilter('all'); setOrganicOnly(false); }}>
                    Limpiar búsqueda
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="product-grid">
            {filtered.map(p => <ProductCard key={p.id} product={p}/>)}
          </div>
        )}
      </section>

      {visibleFarms.length > 0 && (
      <section id="fincas" className="container" style={{ marginBottom: 80, scrollMarginTop: 'var(--scroll-under-chrome)' }}>
        <div style={{ marginBottom: 16 }}>
          <div className="eyebrow">Fincas en el mercado</div>
          <h2 className="section-title">Conoce a quién te alimenta</h2>
        </div>
        <div style={{
          display: 'grid',
          gap: 16,
          gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
        }}>
          {visibleFarms.map(f => (
            <Link key={f.slug} to={`/finca/${f.slug}`} className="card card-pad" style={{ display: 'block' }}>
              <div className="farm-mark" aria-hidden="true">
                <span>{f.name.trim().charAt(0)}</span>
                <small>{f.region}</small>
              </div>
              <div className="eyebrow">{f.barrio.trim() ? `${f.region} · ${f.barrio}` : f.region}</div>
              <div className="serif" style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)', margin: '6px 0 4px' }}>
                {f.name}
              </div>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                {f.since > 0 && f.generation > 0 ? `${f.farmer} · ${f.generation}ª generación` : f.farmer}
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
                {f.tier === 'bonafide'
                  ? <span className="badge badge-bonafide">Bonafide</span>
                  : <span className="badge" style={{ background: '#FAEBC2', color: '#5a4a2a' }}>Patio</span>
                }
                {f.organic && <span className="badge badge-organic">Marcada orgánica</span>}
              </div>
            </Link>
          ))}
        </div>
      </section>
      )}

      {!isFarmer && (
      <section className="container" style={{ marginBottom: 56 }}>
        <div className="hero-cajita">
          <div style={{ position: 'relative', zIndex: 1 }}>
            <div className="eyebrow" style={{ color: 'var(--maduro)' }}>Cajita Local · CSA</div>
            {cajita ? (
              <>
                <h2>{cajita.status === 'pausada' ? 'Tu cajita está pausada' : 'Tu cajita ya está reservada'}</h2>
                <p>
                  {cajita.status === 'pausada'
                    ? 'Puedes reanudarla cuando quieras. Todavía no se cobra.'
                    : <>
                        Cajita {labelCajitaSize(cajita.size)}
                        {cajitaPickup ? <> · se recoge en {cajitaPickup.name}</> : null}
                        {cajitaPickup ? ` · próximo recogido ${formatPickupWhen(cajitaPickup.schedule)}` : ''}.
                        {' '}Todavía no se cobra.
                      </>}
                </p>
                <Link to="/cajita" className="btn btn-accent" style={{ marginTop: 20 }}>
                  Ver mi cajita
                  {Icons.arrow(16, '#225A40')}
                </Link>
              </>
            ) : (
              <>
                <h2>Comparte la cosecha</h2>
                <p>
                  Reserva una cajita semanal y recógela en el punto que escojas.
                  Todavía no se cobra.
                </p>
                <Link to="/cajita" className="btn btn-accent" style={{ marginTop: 20 }}>
                  Reservar cajita
                  {Icons.arrow(16, '#225A40')}
                </Link>
              </>
            )}
          </div>
          <div className="deco">
            <LeafMark size={280} color="#F7F1E3"/>
          </div>
        </div>
      </section>
      )}

      <TriajeExplainer/>

      <MissionSection/>
    </>
    </CatalogStatus>
  );
}

function TriajeExplainer() {
  const grades = [
    {
      letter: 'A',
      label: 'Grado A',
      tag: 'Premium',
      bg: '#E9F0DD',
      color: '#225A40',
      desc: 'Recién cortado, ventana óptima de consumo. Precio base sin ajuste.',
    },
    {
      letter: 'B',
      label: 'Grado B',
      tag: 'Esta semana',
      bg: '#FAEBC2',
      color: '#7d6a1f',
      desc: 'Buen estado, consumo dentro de la semana. Precio estándar.',
    },
    {
      letter: 'C',
      label: 'Consumo inmediato',
      tag: 'Descuento',
      bg: '#F4D5C2',
      color: '#8a3a1f',
      desc: 'Maduro o con marcas leves — descuento automático para evitar desperdicio.',
    },
  ];

  return (
    <section style={{ background: '#fff', padding: '48px 0', borderTop: '1px solid var(--line-soft)', borderBottom: '1px solid var(--line-soft)', marginBottom: 56 }}>
      <div className="container">
        <div className="eyebrow">Grado de frescura</div>
        <h2 className="section-title" style={{ marginTop: 6, marginBottom: 12 }}>
          El agricultor marca el grado al publicar la cosecha.
        </h2>
        <p style={{ fontSize: 'clamp(15px, 1.4vw, 17px)', lineHeight: 1.6, color: 'var(--ink-soft)', maxWidth: '60ch', margin: '0 0 32px' }}>
          Grado A es recién cortado. Grado B se consume esta semana.
          Consumo inmediato baja de precio para que ese producto no se pierda.
          Todavía no hay foto ni revisión automática.
        </p>
        <div style={{
          display: 'grid', gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        }}>
          {grades.map(g => (
            <div key={g.letter} className="card" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{
                  width: 44, height: 44, borderRadius: 100,
                  background: g.bg, color: g.color,
                  fontFamily: 'JetBrains Mono, ui-monospace, monospace',
                  fontWeight: 700, fontSize: 20,
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {g.letter}
                </div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>{g.label}</div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{g.tag}</div>
                </div>
              </div>
              <p style={{ fontSize: 13, color: 'var(--ink-soft)', lineHeight: 1.55, margin: '12px 0 0' }}>
                {g.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function MissionSection() {
  const stats = [
    { value: '85%', label: 'de los alimentos importados', detail: 'Una isla agrícola comprando comida de afuera.' },
    { value: '$1.4M', label: 'recuperables al año', detail: 'Si cada hogar consume $1 diario en producto local.' },
    { value: '7,300', label: 'empleos rurales potenciales', detail: 'Cada $1 que vuelve al campo emplea a alguien.' },
    { value: '47%', label: 'de hogares rurales sin banda', detail: 'Esta versión del mercado y las reservas necesita internet.' },
  ];

  return (
    <section style={{
      background: 'var(--savia)',
      color: 'var(--crema)',
      padding: '56px 0',
      marginBottom: 56,
    }}>
      <div className="container">
        <div className="eyebrow" style={{ color: 'var(--maduro)' }}>Por qué importa</div>
        <h2 style={{
          fontFamily: 'Fraunces, Georgia, serif',
          fontSize: 'clamp(28px, 5vw, 44px)',
          fontWeight: 500,
          letterSpacing: '-0.02em',
          lineHeight: 1.1,
          margin: '8px 0 16px',
          color: 'var(--crema)',
        }}>
          Soberanía alimentaria,<br/>medida en números.
        </h2>
        <p style={{
          fontSize: 'clamp(15px, 1.4vw, 17px)',
          lineHeight: 1.6,
          color: 'rgba(247,241,227,0.85)',
          maxWidth: '60ch',
          margin: '0 0 36px',
        }}>
          Puerto Rico importa el 85% de su comida — y lo paga en vulnerabilidad cada
          vez que un huracán corta los puertos. De La Mata existe para que cada dólar
          que gastas en producto fresco vuelva al agricultor que lo cultivó, aquí.
        </p>
        <div style={{
          display: 'grid', gap: 20,
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        }}>
          {stats.map((s, i) => (
            <div key={i} style={{
              borderTop: '1px solid rgba(247,241,227,0.2)',
              paddingTop: 16,
            }}>
              <div className="serif" style={{
                fontSize: 'clamp(36px, 6vw, 56px)',
                fontWeight: 500,
                letterSpacing: '-0.02em',
                lineHeight: 1,
                color: 'var(--maduro)',
              }}>
                {s.value}
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--crema)', marginTop: 10 }}>
                {s.label}
              </div>
              <div style={{ fontSize: 12, color: 'rgba(247,241,227,0.65)', marginTop: 4, lineHeight: 1.5 }}>
                {s.detail}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
