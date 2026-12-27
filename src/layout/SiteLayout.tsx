import { useEffect } from 'react';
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
