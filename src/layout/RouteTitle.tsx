import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

function titleFor(pathname: string): string {
  if (pathname === '/') return 'De La Mata';
  if (pathname === '/mercado') return 'Mercado · De La Mata';
  if (pathname.startsWith('/finca/')) return 'Finca · De La Mata';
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
  useEffect(() => {
    document.title = titleFor(pathname);
  }, [pathname]);
  return null;
}
