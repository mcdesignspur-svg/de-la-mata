import { useEffect, useLayoutEffect, useRef } from 'react';
import { Link, Outlet, useLocation, useNavigationType } from 'react-router-dom';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { useCart } from '../cart/CartContext';
import { OfflineNotice, useOffline } from '../components/OfflineNotice';
import { markRestored, scrollByEntry } from '../lib/pageScroll';

export function SiteLayout() {
  const { pathname, hash, key } = useLocation();
  const navigationType = useNavigationType();
  const entryRef = useRef(key);
  const pathRef = useRef(pathname);
  const { notice, noticeKind, dismissNotice, itemCount } = useCart();
  const offline = useOffline();
  const showAddedNotice = Boolean(notice) && !(pathname === '/checkout' && noticeKind === 'added');

  useEffect(() => {
    // The browser would otherwise jump to the section in the address when going back.
    const browserMode = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    const remember = () => scrollByEntry.set(entryRef.current, window.scrollY);
    window.addEventListener('scroll', remember, { passive: true });
    return () => {
      window.removeEventListener('scroll', remember);
      window.history.scrollRestoration = browserMode;
    };
  }, []);

  useLayoutEffect(() => {
    const previous = entryRef.current;
    const samePage = pathRef.current === pathname;
    entryRef.current = key;
    pathRef.current = pathname;
    if (previous !== key && samePage) {
      markRestored(null);
      scrollByEntry.set(key, window.scrollY);
      return;
    }
    const saved = navigationType === 'POP' ? scrollByEntry.get(key) : undefined;
    markRestored(saved != null ? key : null);
    if (saved != null) {
      window.scrollTo({ top: saved });
      return;
    }
    if (!hash) window.scrollTo({ top: 0 });
  }, [key, pathname, hash, navigationType]);

  useLayoutEffect(() => {
    if (pathname === '/checkout' && noticeKind === 'added') dismissNotice();
  }, [pathname, noticeKind, dismissNotice]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const node = document.querySelector('.site-notices');
    if (!(node instanceof HTMLElement)) {
      root.style.setProperty('--cart-notice-h', '0px');
      return;
    }
    const apply = () => {
      root.style.setProperty('--cart-notice-h', `${node.getBoundingClientRect().height}px`);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    return () => {
      observer.disconnect();
      root.style.setProperty('--cart-notice-h', '0px');
    };
  }, [notice, showAddedNotice, offline]);

  return (
    <div className="site-shell">
      <SiteHeader />
      {(offline || (notice && showAddedNotice)) && (
        <div className="site-notices">
          {offline && <OfflineNotice />}
        {notice && showAddedNotice && (
          <div className="cart-notice" role="status">
            <div className="container cart-notice-inner">
              <p>{notice}</p>
              <div className="cart-notice-actions">
                {(noticeKind === 'added' || (pathname !== '/checkout' && itemCount > 0)) && (
                  <Link to="/checkout">Ver carrito</Link>
                )}
                <button type="button" onClick={dismissNotice}>Cerrar</button>
              </div>
            </div>
          </div>
        )}
        </div>
      )}
      <main className="site-main">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}
