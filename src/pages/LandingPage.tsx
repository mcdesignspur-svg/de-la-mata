import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icons, LeafMark } from '../components/primitives';
import { SiteFooter } from '../layout/SiteFooter';

const HERO_SRCSET = [
  '/images/hero/hero-640.webp 640w',
  '/images/hero/hero-960.webp 960w',
  '/images/hero/hero-1280.webp 1280w',
].join(', ');

const ROLE_IMAGE_SIZES = '(min-width: 800px) 33vw, 100vw';

const stats = [
  { value: '85%', label: 'de lo que se come en la isla llega importado' },
  { value: '33%', label: 'de hogares viven inseguridad alimentaria' },
  { value: '$1', label: 'al día por hogar mueve el campo local' },
];

const roles = [
  {
    tier: '01  ·  Bonafide',
    title: 'Agricultor',
    description: 'Finca registrada bajo la Ley Núm. 12-2026. Sin tope de ventas y con acceso a incentivos.',
    to: '/onboarding/bonafide',
    image: {
      src: '/images/roles/agricultor-800.webp',
      srcSet: '/images/roles/agricultor-400.webp 400w, /images/roles/agricultor-800.webp 800w',
      alt: 'Agricultor bonafide en el conuco con su cosecha.',
    },
  },
  {
    tier: '02  ·  Patio',
    title: 'Cosecha de patio',
    description: 'El vecino con quenepas de sobra. Validación comunitaria y un tope mensual sencillo.',
    to: '/onboarding/patio',
    image: {
      src: '/images/roles/patio-800.webp',
      srcSet: '/images/roles/patio-400.webp 400w, /images/roles/patio-800.webp 800w',
      alt: 'Vecino compartiendo quenepas y excedentes del patio.',
    },
  },
  {
    tier: '03  ·  Mesa',
    title: 'Consumidor',
    description: 'Fincas cercanas, Cajita Local cada semana y recogido en la iglesia o el centro comunal.',
    to: '/onboarding/consumidor',
    image: {
      src: '/images/roles/consumidor-800.webp',
      srcSet: '/images/roles/consumidor-400.webp 400w, /images/roles/consumidor-800.webp 800w',
      alt: 'Familia recogiendo su Cajita Local en un punto comunitario.',
    },
  },
];

const hotspots = [
  { id: 'surco', label: 'Surco', value: 'Cosecha de hoy', left: '18%', top: '68%' },
  { id: 'batey', label: 'Batey', value: 'Recogido cerca', left: '46%', top: '58%' },
  { id: 'mesa', label: 'Mesa', value: 'Fresco de la mata', left: '74%', top: '52%' },
];

const VISION = ['Del', 'surco', 'a', 'la', 'mesa,', 'sin', 'intermediarios.'];

function clamp(n: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, n));
}

function seg(p: number, a: number, b: number) {
  return clamp((p - a) / (b - a));
}

function ease(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2;
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return reduced;
}

export function LandingPage() {
  const reducedMotion = usePrefersReducedMotion();
  const storyRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [hotspot, setHotspot] = useState<string | null>(null);

  useEffect(() => {
    const story = storyRef.current;
    const stage = stageRef.current;
    if (!story || !stage) return;

    if (reducedMotion) {
      stage.style.setProperty('--sp', '0');
      stage.dataset.beat = 'hero';
      return;
    }

    let frame = 0;
    let running = true;
    let sp = 0;
    let mx = 0;
    let my = 0;
    let sx = 0;
    let sy = 0;
    let last = performance.now();

    const onPointer = (event: PointerEvent) => {
      mx = event.clientX / window.innerWidth - 0.5;
      my = event.clientY / window.innerHeight - 0.5;
    };

    const tick = (now: number) => {
      if (!running) return;
      const dt = Math.min(64, now - last);
      last = now;

      const rect = story.getBoundingClientRect();
      const raw = clamp(-rect.top / Math.max(1, story.offsetHeight - window.innerHeight));
      sp += (raw - sp) * (1 - 0.86 ** (dt / 16.7));
      if (Math.abs(raw - sp) < 0.0002) sp = raw;

      sx += (mx - sx) * 0.06;
      sy += (my - sy) * 0.06;

      const fly = ease(seg(sp, 0.05, 0.7));
      const heroOut = seg(sp, 0.02, 0.12);
      const visionIn = seg(sp, 0.14, 0.24);
      const visionOut = seg(sp, 0.36, 0.44);
      const landIn = seg(sp, 0.45, 0.55);
      const landOut = seg(sp, 0.63, 0.68);
      const stationIn = seg(sp, 0.72, 0.84);

      stage.style.setProperty('--sp', sp.toFixed(4));
      stage.style.setProperty('--fly', fly.toFixed(4));
      stage.style.setProperty('--sx', sx.toFixed(4));
      stage.style.setProperty('--sy', sy.toFixed(4));
      stage.style.setProperty('--hero', (1 - heroOut).toFixed(4));
      stage.style.setProperty('--hero-y', `${(-heroOut * 72).toFixed(2)}px`);
      stage.style.setProperty('--hero-blur', `${(heroOut * 12).toFixed(2)}px`);
      stage.style.setProperty('--vision', (visionIn * (1 - visionOut)).toFixed(4));
      stage.style.setProperty('--vision-in', visionIn.toFixed(4));
      stage.style.setProperty('--vision-out', visionOut.toFixed(4));
      stage.style.setProperty('--land', (landIn * (1 - landOut)).toFixed(4));
      stage.style.setProperty('--land-in', landIn.toFixed(4));
      stage.style.setProperty('--station', stationIn.toFixed(4));
      stage.style.setProperty('--fog', ease(seg(sp, 0.38, 0.5)).toFixed(4));

      if (sp < 0.14) stage.dataset.beat = 'hero';
      else if (sp < 0.42) stage.dataset.beat = 'vision';
      else if (sp < 0.7) stage.dataset.beat = 'land';
      else stage.dataset.beat = 'station';

      frame = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onPointer, { passive: true });
    frame = requestAnimationFrame(tick);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onPointer);
    };
  }, [reducedMotion]);

  return (
    <div className={`landing-page${reducedMotion ? ' is-reduced' : ''}`}>
      <div className="landing-grain" aria-hidden="true" />

      <header className="landing-header">
        <Link to="/" className="brand" aria-label="Inicio">
          <LeafMark size={22} color="#225A40" />
          <span className="serif brand-word">De La Mata</span>
        </Link>
        <nav className="landing-nav" aria-label="Secciones">
          <Link to="/mercado">Mercado</Link>
          <Link to="/cajita">Cajita</Link>
          <Link to="/mapa">Fincas</Link>
          <Link to="/deck">Deck</Link>
        </nav>
        <Link to="/mercado" className="btn btn-primary landing-enter-btn">
          Entrar
        </Link>
      </header>
      <nav className="landing-nav-mobile" aria-label="Secciones">
        <Link to="/mercado">Mercado</Link>
        <Link to="/cajita">Cajita</Link>
        <Link to="/mapa">Fincas</Link>
        <Link to="/deck">Deck</Link>
      </nav>

      <section ref={storyRef} className="landing-story" aria-label="Del surco a la mesa">
        <div ref={stageRef} className="landing-stage" data-beat="hero">
          <div className="landing-cam">
            <picture>
              <source type="image/webp" srcSet={HERO_SRCSET} sizes="100vw" />
              <img
                src="/images/hero/hero-1280.webp"
                srcSet={HERO_SRCSET}
                sizes="100vw"
                alt="Agricultores cosechando en el surco y una familia compartiendo la mesa."
                width={1280}
                height={1024}
                decoding="async"
              />
            </picture>
          </div>
          <div className="landing-mist" aria-hidden="true" />
          <div className="landing-fog" aria-hidden="true" />

          <div className="landing-veil" aria-hidden="true" />

          <div className="landing-layer landing-layer-hero">
            <div className="landing-hero-panel">
              <p className="mono landing-chip">Puerto Rico · marketplace directo</p>
              <h1 className="serif landing-hero-title">
                <span>Del surco</span>
                <span>a la mesa.</span>
              </h1>
              <p className="landing-hero-lede">
                El conuco vende fresco, el barrio recoge cerca, y el dinero se queda en la isla.
              </p>
              <div className="landing-hero-actions">
                <Link to="/mercado" className="btn btn-primary">
                  Entrar al mercado {Icons.arrow(16, '#F7F1E3')}
                </Link>
                <Link to="/onboarding" className="btn btn-ghost landing-hero-ghost">
                  Crear cuenta
                </Link>
              </div>
            </div>
          </div>

          <div className="landing-hud">
            <span className="landing-hud-cross" aria-hidden="true" />
            <div>
              <div className="mono landing-chip">Campo vivo</div>
              <pre className="mono landing-hud-meta">{`LAT  18.22° N\nLON  66.59° W\nISLA  PUERTO RICO`}</pre>
            </div>
          </div>

          <p className="mono landing-caption">
            Sin intermediarios.
            <br />
            Con el idioma del campo.
          </p>
          <p className="mono landing-scroll-hint">Baja para entrar</p>
          <div className="landing-progress" aria-hidden="true">
            <span />
          </div>

          <div className="landing-layer landing-layer-vision">
            <div className="landing-vision-panel">
              <div className="mono landing-chip">La tesis</div>
              <h2 className="serif landing-vision-title">
                {VISION.map((word, i) => (
                  <span key={word} style={{ ['--i' as string]: i }}>
                    {word}
                  </span>
                ))}
              </h2>
              <p>Soberanía alimentaria, no solo comercio.</p>
            </div>
          </div>

          <div className="landing-layer landing-layer-land">
            <p className="landing-land-copy serif">
              Puerto Rico importa casi todo lo que come. De La Mata une el surco con quien come al lado.
            </p>
            {hotspots.map(spot => (
              <button
                key={spot.id}
                type="button"
                className={`landing-hotspot${hotspot === spot.id ? ' is-on' : ''}`}
                style={{ left: spot.left, top: spot.top }}
                aria-pressed={hotspot === spot.id}
                onClick={() => setHotspot(current => (current === spot.id ? null : spot.id))}
              >
                <span className="landing-hotspot-dot" aria-hidden="true" />
                <span className="mono landing-hotspot-label">{spot.label}</span>
                <em>{spot.value}</em>
              </button>
            ))}
          </div>

          <div className="landing-layer landing-layer-station">
            <div className="landing-station-copy">
              <div className="mono landing-chip">Estación de campo</div>
              <h2 className="serif">Lo que se mueve cuando el campo vende directo.</h2>
            </div>
            <div className="landing-station-card">
              <div className="mono">Isla · mesa local</div>
              <div className="serif landing-station-num">85%</div>
              <p>de los alimentos llegan importados. Cada compra local acorta ese viaje.</p>
            </div>
            <ul className="landing-station-list">
              <li><span>01</span> Mercado de fincas cercanas <b>→</b></li>
              <li><span>02</span> Cajita Local cada semana <b>→</b></li>
              <li><span>03</span> Recogido en comunidad <b>→</b></li>
              <li><span>04</span> ATH Móvil conceptual <b>→</b></li>
            </ul>
          </div>
        </div>
      </section>

      <section className="landing-solutions">
        <div className="container">
          <div className="landing-solutions-head">
            <div>
              <div className="mono landing-section-kicker">Tres caminos</div>
              <h2 className="serif landing-section-title">Un perfil para cada quien en el campo.</h2>
            </div>
            <p>
              Bonafide para la finca profesional. Patio para el solar del vecino.
              Consumidor para quien quiere comer local y recoger en comunidad.
            </p>
          </div>

          <div className="landing-roles-grid">
            {roles.map(role => (
              <Link key={role.title} to={role.to} className="landing-role-card">
                <figure className="landing-role-visual">
                  <img
                    src={role.image.src}
                    srcSet={role.image.srcSet}
                    sizes={ROLE_IMAGE_SIZES}
                    alt={role.image.alt}
                    width={800}
                    height={800}
                    decoding="async"
                  />
                </figure>
                <div className="landing-role-body">
                  <div className="mono landing-role-tier">{role.tier}</div>
                  <h3 className="serif landing-role-title">{role.title}</h3>
                  <p className="landing-role-desc">{role.description}</p>
                  <span className="landing-role-link">
                    Empezar {Icons.arrow(14, '#225A40')}
                  </span>
                </div>
              </Link>
            ))}
          </div>

          <div className="landing-stats">
            {stats.map(stat => (
              <div key={stat.label} className="landing-stat">
                <div className="serif landing-stat-value">{stat.value}</div>
                <div className="landing-stat-label">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="landing-close">
        <div className="container landing-close-inner">
          <div>
            <div className="mono landing-section-kicker">Prototipo · MC Designs</div>
            <h2 className="serif landing-section-title">Frontend vivo, data mock, flujos completos.</h2>
            <p className="landing-close-copy">
              Mercado, fincas, Cajita Local, checkout con ATH Móvil conceptual y un pitch deck en{' '}
              <Link to="/deck">/deck</Link>. Sin backend por diseño.
            </p>
          </div>
          <div className="landing-close-actions">
            <Link to="/mercado" className="btn btn-primary">
              Entrar al mercado {Icons.arrow(16, '#F7F1E3')}
            </Link>
            <Link to="/onboarding" className="btn btn-ghost">
              Crear cuenta
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
