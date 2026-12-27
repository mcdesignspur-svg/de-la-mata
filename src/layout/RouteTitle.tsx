import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useCatalog } from '../catalog/CatalogContext';

function farmSlugFrom(pathname: string): string {
  if (!pathname.startsWith('/finca/')) return '';
  const raw = pathname.slice('/finca/'.length).split('/')[0] ?? '';
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function titleFor(pathname: string, farmName: string | undefined, catalogReady: boolean): string {
  if (pathname === '/') return 'De La Mata';
  if (pathname === '/mercado') return 'Mercado · De La Mata';
  if (pathname.startsWith('/finca/')) {
    if (!catalogReady) return 'Finca · De La Mata';
    return farmName ? `${farmName} · De La Mata` : 'Finca no encontrada · De La Mata';
  }
  if (pathname === '/cajita') return 'Cajita Local · De La Mata';
  if (pathname === '/mapa') return 'Puntos de recogido · De La Mata';
  if (pathname === '/checkout') return 'Reservar · De La Mata';
  if (pathname === '/agricultores') return 'Agricultores · De La Mata';
  if (pathname === '/cuenta') return 'Cuenta · De La Mata';
  if (pathname === '/admin') return 'Administración · De La Mata';
  if (pathname === '/entrar') return 'Entrar · De La Mata';
  if (pathname === '/recuperar' || pathname === '/nueva-contrasena') return 'Contraseña · De La Mata';
  if (pathname.startsWith('/onboarding')) return 'Crear cuenta · De La Mata';
  if (pathname === '/deck') return 'Deck · De La Mata';
  return 'Página no encontrada · De La Mata';
}

export function RouteTitle() {
  const { pathname } = useLocation();
  const { getFarmBySlug, loading, error } = useCatalog();
  const farm = getFarmBySlug(farmSlugFrom(pathname));
  const catalogReady = !loading && !error;
  useEffect(() => {
    document.title = titleFor(pathname, farm?.name, catalogReady);
  }, [pathname, farm?.name, catalogReady]);
  return null;
}
