import { useProfile } from '../auth/ProfileContext';
import { useCatalog } from '../catalog/CatalogContext';

export function SessionCheckStatus({ eyebrow = 'Cuenta' }: { eyebrow?: string }) {
  const { sessionError, refresh } = useProfile();
  const { reload } = useCatalog();
  if (!sessionError) return null;
  return (
    <section className="container page-hero">
      <div className="eyebrow">{eyebrow}</div>
      <h1>No pudimos abrir tu cuenta.</h1>
      <p className="lede">{sessionError}</p>
      <button
        type="button"
        className="btn btn-primary"
        style={{ marginTop: 16, minHeight: 44 }}
        onClick={() => {
          void refresh().catch(() => undefined);
          void reload();
        }}
      >
        Intentar de nuevo
      </button>
    </section>
  );
}
