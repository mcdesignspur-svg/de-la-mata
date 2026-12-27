import { useEffect, useState, type FormEvent } from 'react';
import { categories, freshnessNote, unitDisplay } from '../data/products';
import type { FreshnessGrade } from '../data/products';
import type { ProduceKind } from './primitives';
import { authErrorMessage, neon } from '../lib/neon';
import { useCatalog } from '../catalog/CatalogContext';
import { FreshnessBadge } from './FreshnessBadge';
import { useRefreshOnVisible, useRefreshWhileVisible } from '../lib/useRefreshOnVisible';
import { useProfile } from '../auth/ProfileContext';

type Listing = {
  id: string;
  name: string;
  kind: string;
  stock: number;
  base_price: number;
  unit: string;
  freshness_grade: FreshnessGrade;
  active: boolean;
};

export function ProducerListings({ farmSlug, pending }: { farmSlug: string | null; pending: boolean }) {
  const { reload, getFarmBySlug } = useCatalog();
  const { ensureSession } = useProfile();
  const [rows, setRows] = useState<Listing[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<ProduceKind>('aguacate');
  const [price, setPrice] = useState('3');
  const [stock, setStock] = useState('10');
  const [unit, setUnit] = useState<'lb' | 'u' | 'racimo' | 'manojo'>('lb');
  const [grade, setGrade] = useState<FreshnessGrade>('A');

  const load = async () => {
    if (!farmSlug) return;
    const { data, error: queryError } = await neon
      .from('products')
      .select('id, name, kind, stock, base_price, unit, freshness_grade, active')
      .eq('farm_slug', farmSlug)
      .order('name');
    if (queryError) setError(authErrorMessage(queryError));
    else setRows((data ?? []) as Listing[]);
  };

  useEffect(() => { void load(); }, [farmSlug]);
  useRefreshOnVisible(() => { void load(); }, Boolean(farmSlug) && !pending);
  useRefreshWhileVisible(() => { void load(); }, Boolean(farmSlug) && !pending);

  const gradeFields = (nextGrade: FreshnessGrade) => ({
    freshness_grade: nextGrade,
    freshness_note: freshnessNote(nextGrade),
    price_multiplier: nextGrade === 'C' ? 0.7 : 1,
    harvested_hours_ago: nextGrade === 'A' ? 4 : nextGrade === 'B' ? 24 : 72,
  });

  const saveRow = async (row: Listing, patch: Partial<Listing> & {
    freshness_note?: string;
    price_multiplier?: number;
    harvested_hours_ago?: number;
  }) => {
    setError(null);
    if (patch.base_price != null && (!Number.isFinite(patch.base_price) || patch.base_price <= 0)) {
      setError('El precio tiene que ser mayor que cero.');
      return;
    }
    if (patch.stock != null && (!Number.isFinite(patch.stock) || patch.stock < 0)) {
      setError('La cantidad no puede ser negativa.');
      return;
    }
    if (!(await ensureSession())) {
      setError('Tu sesión terminó. Entra otra vez para cambiar la cosecha.');
      return;
    }
    const { error: updateError } = await neon.from('products').update(patch).eq('id', row.id);
    if (updateError) {
      setError(authErrorMessage(updateError));
      return;
    }
    await load();
    await reload();
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!farmSlug) return;
    setError(null);
    const nextPrice = Number(price);
    const nextStock = Number(stock);
    if (!name.trim() || !Number.isFinite(nextPrice) || nextPrice <= 0 || !Number.isFinite(nextStock) || nextStock < 0) {
      setError('Revisa el nombre, el precio y la cantidad.');
      return;
    }
    if (!(await ensureSession())) {
      setError('Tu sesión terminó. Entra otra vez para publicar.');
      return;
    }
    const id = `${kind}-${farmSlug}-${Date.now()}`;
    const { error: insertError } = await neon.from('products').insert({
      id,
      farm_slug: farmSlug,
      kind,
      name: name.trim(),
      base_price: nextPrice,
      unit,
      stock: nextStock,
      ...gradeFields(grade),
      active: true,
      organic: getFarmBySlug(farmSlug)?.organic ?? false,
    });
    if (insertError) {
      setError(authErrorMessage(insertError));
      return;
    }
    setName('');
    await load();
    await reload();
  };

  if (pending) {
    return (
      <section className="container" style={{ marginBottom: 32 }}>
        <div className="card card-pad">
          <div className="eyebrow">Revisión</div>
          <p style={{ margin: '8px 0 0' }}>Tu cuenta está pendiente. Cuando se apruebe, podrás publicar cosecha aquí.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="container" style={{ marginBottom: 32 }}>
      <h2 className="section-title" style={{ marginBottom: 16 }}>Publicar cosecha</h2>
      <form onSubmit={onSubmit} className="card card-pad" style={{ display: 'grid', gap: 12 }}>
        <div className="field">
          <label className="field-label" htmlFor="listing-name">Producto</label>
          <input id="listing-name" className="field-input" value={name} onChange={e => setName(e.target.value)} required />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="listing-kind">Cultivo</label>
          <select id="listing-kind" className="field-select" value={kind} onChange={e => setKind(e.target.value as ProduceKind)}>
            {categories.map(c => <option key={c.kind} value={c.kind}>{c.label}</option>)}
          </select>
        </div>
        <div className="listing-fields">
          <div className="field">
            <label className="field-label" htmlFor="listing-price">Precio</label>
            <input id="listing-price" className="field-input" type="number" min="0" step="0.01" value={price} onChange={e => setPrice(e.target.value)} required />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="listing-stock">Cantidad</label>
            <input id="listing-stock" className="field-input" type="number" min="0" step="0.5" value={stock} onChange={e => setStock(e.target.value)} required />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="listing-unit">Unidad</label>
            <select id="listing-unit" className="field-select" value={unit} onChange={e => setUnit(e.target.value as typeof unit)}>
              <option value="lb">lb</option>
              <option value="u">unidad</option>
              <option value="racimo">racimo</option>
              <option value="manojo">manojo</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="listing-grade">Frescura</label>
          <select id="listing-grade" className="field-select" value={grade} onChange={e => setGrade(e.target.value as FreshnessGrade)}>
            <option value="A">Grado A</option>
            <option value="B">Grado B</option>
            <option value="C">Consumo inmediato</option>
          </select>
        </div>
        {error && <p style={{ color: 'var(--tierra)', margin: 0 }}>{error}</p>}
        <button type="submit" className="btn btn-primary">Publicar en el mercado</button>
      </form>

      <div style={{ display: 'grid', gap: 8, marginTop: 16 }}>
        {rows.map(row => (
          <div key={row.id} className="card" style={{ padding: 14, display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ fontWeight: 600 }}>{row.name}</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                  {row.active ? 'En el mercado' : 'Oculto'} · {row.stock} {unitDisplay(row.unit, row.stock)}
                </div>
              </div>
              <FreshnessBadge grade={row.freshness_grade} />
            </div>
            <div className="listing-edit">
              <label className="field" style={{ margin: 0 }}>
                <span className="field-label">Precio</span>
                <input
                  key={`price-${row.id}-${row.base_price}`}
                  className="field-input"
                  type="number"
                  min="0"
                  step="0.01"
                  defaultValue={Number(row.base_price)}
                  id={`price-${row.id}`}
                />
              </label>
              <label className="field" style={{ margin: 0 }}>
                <span className="field-label">Cantidad</span>
                <input
                  key={`stock-${row.id}-${row.stock}`}
                  className="field-input"
                  type="number"
                  min="0"
                  step="0.5"
                  defaultValue={Number(row.stock)}
                  id={`stock-${row.id}`}
                />
              </label>
              <label className="field" style={{ margin: 0 }}>
                <span className="field-label">Frescura</span>
                <select
                  className="field-select"
                  value={row.freshness_grade}
                  aria-label={`Frescura de ${row.name}`}
                  onChange={event => {
                    const nextGrade = event.target.value as FreshnessGrade;
                    void saveRow(row, gradeFields(nextGrade));
                  }}
                >
                  <option value="A">Grado A</option>
                  <option value="B">Grado B</option>
                  <option value="C">Consumo inmediato</option>
                </select>
              </label>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  const price = Number((document.getElementById(`price-${row.id}`) as HTMLInputElement).value);
                  const stock = Number((document.getElementById(`stock-${row.id}`) as HTMLInputElement).value);
                  void saveRow(row, { base_price: price, stock });
                }}
              >
                Guardar
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  if (row.active && !window.confirm('¿Ocultar esta cosecha del mercado?')) return;
                  void saveRow(row, { active: !row.active });
                }}
              >
                {row.active ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
