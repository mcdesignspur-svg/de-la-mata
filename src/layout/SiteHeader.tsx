import { useEffect, useRef, useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { LeafMark, Icons } from '../components/primitives';
import { useCart } from '../cart/CartContext';
import { useProfile, profileLabels } from '../auth/ProfileContext';
import { useCatalog } from '../catalog/CatalogContext';
import { cartCountLabel } from '../data/products';
import { isBuyerReturn, loginHref, withReturnTo } from '../lib/returnTo';
import { signOutMessage } from '../lib/neon';

const nav = [
  { to: '/mercado',       label: 'Mercado' },
  { to: '/cajita',        label: 'Cajita Local' },
  { to: '/mapa',          label: 'Recogido' },
  { to: '/agricultores',  label: 'Agricultores' },
];

export function SiteHeader() {
  const { lines, itemCount, clear: clearCart } = useCart();
  const { getProductById } = useCatalog();
  const { profile, userId, email, loading, sessionError, clear } = useProfile();
  const location = useLocation();
  const navigate = useNavigate();
  const here = `${location.pathname}${location.search}${location.hash}`;
  const entrarTo = loginHref(here);
  const uneteTo = isBuyerReturn(here)
    ? withReturnTo('/onboarding/consumidor', here)
    : withReturnTo('/onboarding', here);
  const cartLabel = cartCountLabel(lines, id => getProductById(id)?.unit);
  const [open, setOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setOpen(false);
    setProfileMenuOpen(false);
  }, [location.key]);

  // Close either menu on an outside tap or Escape.
  useEffect(() => {
    if (!profileMenuOpen && !open) return;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (profileMenuRef.current && !profileMenuRef.current.contains(target)) setProfileMenuOpen(false);
      if (headerRef.current && !headerRef.current.contains(target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      setProfileMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [profileMenuOpen, open]);

  const firstName = profile ? profile.name.split(' ')[0] : 'Cuenta';

  return (
    <header className="site-header" ref={headerRef}>
      <div className="site-header-inner">
        <Link to="/" className="brand" onClick={() => setOpen(false)}>
          <LeafMark size={24} color="#225A40"/>
          <span className="serif brand-word">De La Mata</span>
        </Link>

        <nav className={`site-nav ${open ? 'is-open' : ''}`}>
          {nav.map(n => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/mercado'}
              className={({ isActive }) => `site-nav-link ${isActive ? 'is-active' : ''}`}
              onClick={() => setOpen(false)}
            >
              {n.label}
            </NavLink>
          ))}
          {!loading && !profile && !userId && !sessionError && (
            <>
              <Link to={entrarTo} className="site-nav-link site-nav-auth" onClick={() => setOpen(false)}>
                Entrar
              </Link>
              <Link to={uneteTo} className="site-nav-link site-nav-auth" onClick={() => setOpen(false)}>
                Únete
              </Link>
            </>
          )}
        </nav>

        <div className="site-header-actions">
          {loading || (sessionError && !profile) ? (
            <span className="profile-pill" aria-hidden="true" />
          ) : profile || userId ? (
            <div ref={profileMenuRef} className="profile-menu-anchor">
              <button
                type="button"
                className="profile-pill"
                aria-label={`${firstName}. Abrir menú de cuenta`}
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                onClick={() => {
                  setOpen(false);
                  setProfileMenuOpen(o => !o);
                  setLeaveError(null);
                }}
              >
                <span className="profile-avatar" aria-hidden="true">
                  {firstName.charAt(0).toUpperCase()}
                </span>
                <span className="profile-pill-name">{firstName}</span>
              </button>
              {profileMenuOpen && (
                <div role="menu" className="profile-menu">
                  <div className="profile-menu-header">
                    <div style={{ fontSize: 14, fontWeight: 600, overflowWrap: 'anywhere' }}>{profile ? profile.name : email}</div>
                    <div className="mono" style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>
                      {profile ? profileLabels[profile.type].label : 'Cuenta sin terminar'}
                    </div>
                  </div>
                  <div className="profile-menu-list">
                    {profile ? (
                      <Link to="/cuenta" role="menuitem" onClick={() => setProfileMenuOpen(false)}>
                        {profile.type === 'consumidor' ? 'Mi cuenta' : 'Mi panel'}
                      </Link>
                    ) : (
                      <Link to={uneteTo} role="menuitem" onClick={() => setProfileMenuOpen(false)}>
                        Completar cuenta
                      </Link>
                    )}
                    {profile?.isAdmin && (
                      <Link to="/admin" role="menuitem" onClick={() => setProfileMenuOpen(false)}>
                        Administración
                      </Link>
                    )}
                    {profile?.type === 'consumidor' && (
                      <Link to="/cajita" role="menuitem" onClick={() => setProfileMenuOpen(false)}>
                        Mi Cajita Local
                      </Link>
                    )}
                    {leaveError && (
                      <p className="profile-menu-error" role="alert">{leaveError}</p>
                    )}
                    <button
                      type="button"
                      role="menuitem"
                      disabled={leaving}
                      onClick={() => {
                        void (async () => {
                          setLeaving(true);
                          setLeaveError(null);
                          try {
                            await clear();
                            clearCart();
                            setProfileMenuOpen(false);
                            navigate('/', { replace: true });
                            window.scrollTo({ top: 0 });
                          } catch (err) {
                            setLeaveError(signOutMessage(err));
                          } finally {
                            setLeaving(false);
                          }
                        })();
                      }}
                      className="profile-menu-signout"
                    >
                      {leaving ? 'Saliendo…' : 'Salir'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link to={entrarTo} className="join-btn header-auth">Entrar</Link>
              <Link to={uneteTo} className="join-btn header-auth">Únete</Link>
            </>
          )}

          <Link to="/checkout" className="cart-btn" aria-label={itemCount > 0 ? `Carrito, ${cartLabel}` : 'Carrito'}>
            {Icons.bag(20, '#225A40')}
            {itemCount > 0 && <span className="cart-badge">{itemCount}</span>}
          </Link>
          <button
            className="menu-btn"
            aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={open}
            onClick={() => {
              setProfileMenuOpen(false);
              setOpen(o => !o);
            }}
          >
            {open ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" stroke="#225A40" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h16" stroke="#225A40" strokeWidth="2" strokeLinecap="round"/>
              </svg>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
