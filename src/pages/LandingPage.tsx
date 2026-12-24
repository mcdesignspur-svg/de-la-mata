import { useEffect, useMemo, useRef, useState } from 'react';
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

const MANIFESTO =
  'Puerto Rico importa casi todo lo que come. Eso encarece la mesa, concentra el riesgo en el Puerto de San Juan y deja al campo sin un canal justo. De La Mata une el surco con quien come al lado.';

const HIGHLIGHT = new Set(['surco', 'mesa,', 'lado.']);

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
  const [phase, setPhase] = useState<'idle' | 'playing' | 'open'>('idle');
  const manifestoRef = useRef<HTMLParagraphElement>(null);
  const words = useMemo(() => MANIFESTO.split(' '), []);

  useEffect(() => {
    if (reducedMotion) {
      setPhase('open');
      return;
    }

    let cancelled = false;
    const start = () => {
      if (!cancelled) setPhase('playing');
    };

    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    fontsReady.then(start);
    const fallback = window.setTimeout(start, 900);

    return () => {
      cancelled = true;
      window.clearTimeout(fallback);
    };
  }, [reducedMotion]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const done = window.setTimeout(() => setPhase('open'), 2200);
    return () => window.clearTimeout(done);
  }, [phase]);

  useEffect(() => {
    const el = manifestoRef.current;
    if (!el) return;

    const pieces = [...el.querySelectorAll<HTMLElement>('.landing-manifesto-word')];
    if (reducedMotion) {
      pieces.forEach(piece => {
        piece.style.opacity = '1';
      });
      return;
    }

    pieces.forEach(piece => {
      piece.style.opacity = '0.28';
    });

    let ticking = false;
    const update = () => {
      ticking = false;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const progress = Math.min(1, Math.max(0, (0.92 * vh - rect.top) / (0.38 * vh + rect.height * 0.55)));
      const n = pieces.length;
      pieces.forEach((piece, i) => {
        const start = i / n - 0.12;
        const end = i / n + 0.08;
        const t = Math.min(1, Math.max(0, (progress - start) / (end - start)));
        piece.style.opacity = (0.28 + 0.72 * t).toFixed(3);
      });
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', update);
    };
  }, [reducedMotion, words]);

  const replay = () => {
    if (reducedMotion) return;
    setPhase('idle');
    window.requestAnimationFrame(() => setPhase('playing'));
  };

  return (
    <div className={`landing-page is-${phase}`}>
      <div className="landing-grain" aria-hidden="true" />

      <section className="landing-hero">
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

        <div className="landing-hero-stage">
          <p className="mono landing-hero-kicker">De La Mata · Puerto Rico</p>

          <h1 className="landing-word serif" aria-label="De La Mata">
            <span className="landing-word-half">MA</span>
            <span className="landing-pill">
              <picture>
                <source type="image/webp" srcSet={HERO_SRCSET} sizes="(min-width: 721px) 42vw, 100vw" />
                <img
                  src="/images/hero/hero-1280.webp"
                  srcSet={HERO_SRCSET}
                  sizes="(min-width: 721px) 42vw, 100vw"
                  alt="Agricultores cosechando en el surco y una familia compartiendo la mesa."
                  width={1280}
                  height={1024}
                  decoding="async"
                />
              </picture>
              <span className="landing-pill-line" aria-hidden="true" />
            </span>
            <span className="landing-word-half">TA</span>
          </h1>

          <p className="landing-hero-line serif">Del surco a la mesa.</p>
        </div>

        <div className="landing-hero-foot">
          <p className="landing-hero-blurb">
            Marketplace agrícola directo. El conuco vende fresco, el barrio recoge cerca, y el dinero se queda en la isla.
          </p>
          <span className="landing-hero-rule" aria-hidden="true" />
          <div className="landing-hero-actions">
            <Link to="/mercado" className="btn btn-primary landing-hero-cta">
              Entrar al mercado {Icons.arrow(16, '#F7F1E3')}
            </Link>
            <button type="button" className="landing-replay" onClick={replay}>
              Ver de nuevo
            </button>
          </div>
        </div>
      </section>

      <section className="landing-manifesto">
        <div className="container">
          <div className="mono landing-manifesto-kicker">La tesis</div>
          <p ref={manifestoRef} className="landing-manifesto-copy serif">
            {words.map((word, i) => (
              <span
                key={`${word}-${i}`}
                className={`landing-manifesto-word${HIGHLIGHT.has(word) ? ' is-key' : ''}`}
              >
                {word}{' '}
              </span>
            ))}
          </p>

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

      <section className="landing-roles">
        <div className="container">
          <div className="mono landing-section-kicker">Tres caminos</div>
          <h2 className="serif landing-section-title">Un perfil para cada quien en el campo.</h2>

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
