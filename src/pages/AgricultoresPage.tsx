import { Link } from 'react-router-dom';
import { Icons, ProduceGlyph } from '../components/primitives';
import type { FarmTier } from '../data/farms';
import { effectivePrice, stockAvailabilityLabel } from '../data/products';
import { useCatalog } from '../catalog/CatalogContext';
import { CatalogStatus } from '../components/CatalogStatus';
import { useProfile } from '../auth/ProfileContext';

const tiers: {
  id: FarmTier;
  label: string;
  tagline: string;
  bullets: string[];
  bg: string;
  fg: string;
  accent: string;
}[] = [
  {
    id: 'bonafide',
    label: 'Agricultor Bonafide',
    tagline: 'Para fincas con perfil Bonafide.',
    bullets: [
      'Sin límite mensual de venta',
      'Pensado para fincas Bonafide',
      'El cobro todavía no se hace en la app',
      'Registro: guardamos tu número Bonafide y la cuenta queda pendiente',
    ],
    bg: 'var(--savia)',
    fg: 'var(--crema)',
    accent: 'var(--maduro)',
  },
  {
    id: 'patio',
    label: 'Cosecha de Patio',
    tagline: 'Para vecinos con árboles y excedentes en casa.',
    bullets: [
      'Un Bonafide te recomienda al crear la cuenta',
      'Tope mensual de venta para mantener simplicidad legal',
      'El cobro todavía no se hace en la app',
      'Registro: guardamos el nombre y el número de quien te recomienda',
    ],
    bg: '#FAEBC2',
    fg: '#5a4a2a',
    accent: '#8a3a1f',
  },
];

export function AgricultoresPage() {
  const { farms, products, pickupPoints, getFarmBySlug } = useCatalog();
  const { profile, loading: profileLoading } = useProfile();
  const available = products.filter(product => product.stock > 0);
  const preview = [...available].sort((a, b) => a.name.localeCompare(b.name, 'es')).slice(0, 4);
  const farmer = profile?.type === 'bonafide' || profile?.type === 'patio';
  const accountTo = profile?.isAdmin ? '/admin' : '/cuenta';
  const publishTo = farmer && profile?.status === 'active' ? '/cuenta#publicar' : profile ? accountTo : '/onboarding';
  const publishHint = farmer
    ? profile?.status === 'active'
      ? 'Abre tu panel. Ahí anotas producto, precio y cantidad, y puedes corregirlos u ocultar la cosecha.'
      : 'Abre tu panel. Cuando se apruebe la cuenta, publicas desde ahí.'
    : profile?.type === 'consumidor'
      ? 'Esta cuenta es de consumidor. La cosecha se publica desde una cuenta de agricultor.'
      : 'Crea tu cuenta de agricultor. Después anotas producto, precio y cantidad.';
  const publishCard = (actionable: boolean) => (
    <>
      {actionable && (
        <div style={{
          width: 48, height: 48, borderRadius: 12, background: 'var(--cosecha)',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0,
        }}>
          {Icons.plus(24, '#fff')}
        </div>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Publicar cosecha</div>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{publishHint}</div>
      </div>
    </>
  );
  const publishStyle = {
    padding: 16,
    border: '1px dashed var(--cosecha)',
    display: 'flex',
    alignItems: 'center',
    gap: 14,
    color: 'inherit',
    textDecoration: 'none',
  } as const;

  return (
    <CatalogStatus eyebrow="Agricultores">
    <>
      <section className="page-hero-dark deeper">
        <div className="agri-banner">
          Esta versión necesita internet · el cobro todavía no se hace en la app
        </div>
        <div className="container" style={{ position: 'relative', paddingTop: 28 }}>
          <div className="eyebrow" style={{ color: 'var(--maduro)' }}>Para agricultores</div>
          <h1>El campo importa.<br/>Publica tu cosecha.</h1>
          <p>
            Crea tu cuenta y publica cosecha desde el panel. Esta versión necesita internet.
            El cobro todavía no se hace en la app.
          </p>
        </div>
      </section>

      <section className="container" style={{ marginTop: 48, marginBottom: 64 }}>
        <div className="eyebrow">Dos caminos a la red</div>
        <h2 className="section-title" style={{ marginTop: 6, marginBottom: 8 }}>
          Bonafide o Cosecha de Patio.
        </h2>
        <p style={{
          fontSize: 'clamp(15px, 1.4vw, 17px)',
          lineHeight: 1.6,
          color: 'var(--ink-soft)',
          maxWidth: '60ch',
          margin: '0 0 28px',
        }}>
          Bonafide es para fincas que venden con regularidad.
          Patio es para el vecino que vende quenepas del árbol del patio
          y para la abuela con un canasto de huevos. La cuenta se revisa antes de publicar.
        </p>

        <div style={{
          display: 'grid', gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        }}>
          {tiers.map(t => (
            <div key={t.id} style={{
              background: t.bg,
              color: t.fg,
              borderRadius: 20,
              padding: 24,
              position: 'relative',
              overflow: 'hidden',
            }}>
              <div className="mono" style={{ fontSize: 11, color: t.accent, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                {t.id === 'bonafide' ? 'Nivel 1 · Profesional' : 'Nivel 2 · Comunitario'}
              </div>
              <div className="serif" style={{
                fontSize: 'clamp(22px, 2.6vw, 28px)',
                fontWeight: 500,
                letterSpacing: '-0.01em',
                lineHeight: 1.15,
                margin: '8px 0 8px',
                color: t.fg,
              }}>
                {t.label}
              </div>
              <p style={{ fontSize: 14, lineHeight: 1.5, opacity: 0.85, margin: '0 0 16px' }}>
                {t.tagline}
              </p>
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
                {t.bullets.map((b, i) => (
                  <li key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, lineHeight: 1.5 }}>
                    <span style={{
                      color: t.accent, fontWeight: 700, flexShrink: 0,
                      marginTop: 2, fontSize: 14, lineHeight: 1,
                    }}>
                      ✦
                    </span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>

              <Link
                to={profile ? accountTo : `/onboarding/${t.id}`}
                className="btn"
                style={{
                  marginTop: 20,
                  background: t.id === 'bonafide' ? 'var(--maduro)' : 'var(--savia)',
                  color: t.id === 'bonafide' ? 'var(--savia)' : 'var(--crema)',
                  width: '100%',
                }}
              >
                {profile
                  ? (profile.type === 'consumidor' ? 'Ir a tu cuenta' : 'Ir a tu panel')
                  : `Empezar registro ${t.label}`}
                {' '}
                {Icons.arrow(16, t.id === 'bonafide' ? '#225A40' : '#F7F1E3')}
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="container" style={{ marginBottom: 64 }}>
        <div className="eyebrow">Ahora en el mercado</div>
        <h2 className="section-title" style={{ marginTop: 6, marginBottom: 8 }}>
          Lo que ya está publicado
        </h2>
        <p style={{ margin: '0 0 24px', color: 'var(--muted)', fontSize: 14 }}>
          Estos números salen del mercado. Tu panel muestra las reservas y la cosecha de tu cuenta.
        </p>

        <div style={{
          display: 'grid', gap: 12,
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          marginBottom: 24,
        }}>
          {[
            { v: String(farms.length), u: farms.length === 1 ? 'finca' : 'fincas', c: 'var(--maduro)', to: '/mercado#fincas' },
            { v: String(available.length), u: available.length === 1 ? 'producto' : 'productos', c: 'var(--cosecha)', to: '/mercado' },
            { v: String(pickupPoints.length), u: pickupPoints.length === 1 ? 'recogido' : 'recogidos', c: 'var(--savia)', to: '/mapa' },
          ].map(s => (
            <Link key={s.u} to={s.to} className="card card-pad kpi-card agri-kpi-link">
              <div className="serif kpi-value" style={{ color: s.c }}>{s.v}</div>
              <div className="eyebrow" style={{ marginTop: 4 }}>{s.u}</div>
            </Link>
          ))}
        </div>

        <div style={{ display: 'grid', gap: 16 }}>
          {profileLoading ? (
            <div className="card card-pad" style={publishStyle}>
              {publishCard(false)}
            </div>
          ) : profile?.type === 'consumidor' ? (
            <div className="card card-pad" style={{ ...publishStyle, border: '1px solid var(--line-soft)' }}>
              {publishCard(false)}
            </div>
          ) : (
            <Link to={publishTo} className="card card-pad" style={publishStyle}>
              {publishCard(true)}
            </Link>
          )}

          <div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 }}>
              <div className="eyebrow">En el mercado ahora</div>
              <Link to="/mercado" style={{ fontSize: 13, color: 'var(--savia)', minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>Ver mercado</Link>
            </div>
            {preview.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--muted)' }}>Ahora mismo no hay producto disponible.</p>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                {preview.map(product => {
                  const farm = getFarmBySlug(product.farmSlug);
                  return (
                  <div
                    key={product.id}
                    className="card agri-preview-card"
                  >
                    <Link
                      to={`/finca/${product.farmSlug}#producto-${product.id}`}
                      className="agri-preview-product"
                    >
                      <ProduceGlyph kind={product.kind} size={48}/>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>{product.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{stockAvailabilityLabel(product.stock, product.unit)}</div>
                      </div>
                      <div className="serif" style={{ fontSize: 17, fontWeight: 500, color: 'var(--savia)', flexShrink: 0 }}>
                        ${effectivePrice(product).toFixed(2)}
                      </div>
                    </Link>
                    {farm
                      ? <Link to={`/finca/${farm.slug}`} className="dest-link agri-preview-farm">{farm.name}</Link>
                      : <div style={{ fontSize: 12, color: 'var(--muted)' }}>{product.farmSlug}</div>}
                  </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="container" style={{ marginBottom: 64 }}>
        <h2 className="section-title" style={{ marginBottom: 24 }}>
          Cómo funciona
        </h2>
        <div style={{
          display: 'grid', gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        }}>
          {[
            {
              n: '01',
              t: 'Revisamos tu cuenta',
              d: 'Si eres Bonafide, guardamos tu número. Si eres Patio, guardamos quién te recomienda. La cuenta queda pendiente hasta la revisión.',
            },
            {
              n: '02',
              t: 'Publicas desde el panel',
              d: 'Publicas precio y cantidad desde el panel. Puedes corregirlos u ocultar una cosecha sin borrarla.',
            },
            {
              n: '03',
              t: 'Reservas sin intermediarios',
              d: 'El comprador reserva y recoge en un punto comunitario. El cobro todavía no se hace en la app.',
            },
          ].map(s => (
            <div key={s.n} className="card card-pad" style={{ padding: 20 }}>
              <div className="mono" style={{ fontSize: 11, color: 'var(--maduro)', letterSpacing: '0.15em' }}>
                {s.n}
              </div>
              <div className="serif" style={{ fontSize: 22, fontWeight: 500, color: 'var(--ink)', margin: '8px 0 6px' }}>
                {s.t}
              </div>
              <div style={{ fontSize: 13, color: 'var(--ink-soft)', lineHeight: 1.55 }}>
                {s.d}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="container" style={{ marginBottom: 80 }}>
        <div className="card card-pad" style={{
          padding: 32,
          background: 'var(--crema)',
          borderRadius: 24,
          border: '1px solid rgba(184,98,58,0.2)',
        }}>
          <div className="eyebrow">{profile ? 'Tu cuenta' : 'Únete'}</div>
          <h2 className="section-title" style={{ marginTop: 6, marginBottom: 8 }}>
            {profile ? 'Ya tienes una cuenta abierta.' : 'Empieza tu registro'}
          </h2>
          <p style={{ color: 'var(--ink-soft)', fontSize: 15, lineHeight: 1.6, maxWidth: '50ch', marginTop: 0 }}>
            {profile
              ? 'Cada cuenta queda con un solo perfil. Abre la tuya para seguir.'
              : 'Cuatro pasos guiados, sin contrato de exclusividad, sin cuotas mensuales. Escoge el camino correcto y lo terminas en dos minutos.'}
          </p>

          {profile ? (
            <div style={{ marginTop: 24 }}>
              <Link to={accountTo} className="btn btn-primary">
                {profile.type === 'consumidor' ? 'Ir a tu cuenta' : 'Ir a tu panel'} {Icons.arrow(16, '#F7F1E3')}
              </Link>
            </div>
          ) : (
            <>
              <div style={{
                display: 'grid', gap: 12, marginTop: 24,
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              }}>
                <Link to="/onboarding/bonafide" className="btn btn-primary" style={{ width: '100%' }}>
                  Registro Bonafide {Icons.arrow(16, '#F7F1E3')}
                </Link>
                <Link to="/onboarding/patio" className="btn" style={{
                  width: '100%',
                  background: '#FAEBC2',
                  color: '#5a4a2a',
                }}>
                  Registro de Patio {Icons.arrow(16, '#5a4a2a')}
                </Link>
              </div>

              <p className="mono" style={{ fontSize: 11, color: 'var(--muted)', marginTop: 16 }}>
                ¿No estás seguro? <Link to="/onboarding" className="text-link">Te ayudamos a escoger</Link>
              </p>
            </>
          )}
        </div>
      </section>
    </>
    </CatalogStatus>
  );
}
