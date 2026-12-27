import { useEffect, useLayoutEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { useCart } from '../cart/CartContext';

export function SiteLayout() {
  const { pathname, hash } = useLocation();
  const { notice, dismissNotice } = useCart();
  useEffect(() => {
    if (!hash) window.scrollTo({ top: 0 });
  }, [pathname, hash]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const node = document.querySelector('.cart-notice');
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
  }, [notice]);

  return (
    <div className="site-shell">
      <SiteHeader />
      {notice && (
        <div className="cart-notice" role="status">
          <div className="container cart-notice-inner">
            <p>{notice}</p>
            <button type="button" onClick={dismissNotice}>Cerrar</button>
          </div>
        </div>
      )}
      <main className="site-main">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}
