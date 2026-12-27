import type { ReactNode } from 'react';
import { useCatalog } from '../catalog/CatalogContext';

export function CatalogStatus({
  children,
  eyebrow = 'Mercado',
}: {
  children: ReactNode;
  eyebrow?: string;
}) {
  const { loading, error, reload } = useCatalog();
  if (loading) {
    return (
      <section className="container page-hero">
        <div className="eyebrow">{eyebrow}</div>
        <h1>Cargando la cosecha…</h1>
      </section>
    );
  }
  if (error) {
    return (
      <section className="container page-hero">
        <div className="eyebrow">{eyebrow}</div>
        <h1>No pudimos cargar el catálogo.</h1>
        <p className="lede">{error}</p>
        <button type="button" className="btn btn-primary" style={{ marginTop: 16, minHeight: 44 }} onClick={() => void reload()}>
          Intentar de nuevo
        </button>
      </section>
    );
  }
  return children;
}
