import { useEffect, useRef, useState, type FormEvent } from 'react';
import { categories, freshnessNote, priceUnitLabel, unitDisplay } from '../data/products';
import type { FreshnessGrade } from '../data/products';
import type { ProduceKind } from './primitives';
import { authErrorMessage, neon } from '../lib/neon';
import { useCatalog } from '../catalog/CatalogContext';
import { FreshnessBadge } from './FreshnessBadge';
import { useRefreshOnVisible, useRefreshWhileVisible } from '../lib/useRefreshOnVisible';
import { useProfile } from '../auth/ProfileContext';
import { subscribeOrderChanged } from '../lib/orderSync';
import { useAnchorScroll } from '../lib/pageScroll';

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

function errorText(error: unknown, fallback: string): string {
  const message = authErrorMessage(error);
  return error && typeof error === 'object' && 'message' in error && message === error.message ? fallback : message;
}

const DRAFT_PREFIX = 'dlm:cosecha:';
const EDITS_PREFIX = 'dlm:cosecha-edits:';
const UNITS = ['lb', 'u', 'racimo', 'manojo'] as const;
type ListingUnit = typeof UNITS[number];

type ListingDraft = {
  name: string;
  kind: ProduceKind;
  price: string;
  stock: string;
  unit: ListingUnit;
  grade: FreshnessGrade;
};

const emptyDraft: ListingDraft = {
  name: '',
  kind: 'aguacate',
  price: '3',
  stock: '10',
  unit: 'lb',
  grade: 'A',
};

function isDraftEmpty(draft: ListingDraft): boolean {
  return !draft.name.trim()
    && draft.kind === emptyDraft.kind
    && draft.price === emptyDraft.price
    && draft.stock === emptyDraft.stock
    && draft.unit === emptyDraft.unit
    && draft.grade === emptyDraft.grade;
}

function readListingDraft(farmSlug: string | null): ListingDraft {
  if (!farmSlug) return emptyDraft;
  try {
    const raw = window.sessionStorage.getItem(DRAFT_PREFIX + farmSlug);
    if (!raw) return emptyDraft;
    const stored = JSON.parse(raw) as Partial<ListingDraft>;
    const kind = categories.some(category => category.kind === stored.kind) ? stored.kind as ProduceKind : emptyDraft.kind;
    const unit = UNITS.includes(stored.unit as ListingUnit) ? stored.unit as ListingUnit : emptyDraft.unit;
    const grade = stored.grade === 'A' || stored.grade === 'B' || stored.grade === 'C' ? stored.grade : emptyDraft.grade;
    return {
      name: typeof stored.name === 'string' ? stored.name.slice(0, 80) : emptyDraft.name,
      kind,
      price: typeof stored.price === 'string' ? stored.price : emptyDraft.price,
      stock: typeof stored.stock === 'string' ? stored.stock : emptyDraft.stock,
      unit,
      grade,
    };
  } catch {
    return emptyDraft;
  }
}

function saveListingDraft(farmSlug: string | null, draft: ListingDraft) {
  if (!farmSlug) return;
  try {
    if (isDraftEmpty(draft)) window.sessionStorage.removeItem(DRAFT_PREFIX + farmSlug);
    else window.sessionStorage.setItem(DRAFT_PREFIX + farmSlug, JSON.stringify(draft));
  } catch {
    // sessionStorage may be unavailable
  }
}

type ListingEdit = { value: string; from: number };

function readListingEdits(farmSlug: string | null): Record<string, ListingEdit> {
  if (!farmSlug) return {};
  try {
    const raw = window.sessionStorage.getItem(EDITS_PREFIX + farmSlug);
    if (!raw) return {};
    const stored = JSON.parse(raw) as Record<string, unknown>;
    const next: Record<string, ListingEdit> = {};
    for (const [key, entry] of Object.entries(stored)) {
      if (!/^(price|stock)-/.test(key) || !entry || typeof entry !== 'object') continue;
      const value = (entry as { value?: unknown }).value;
      const from = (entry as { from?: unknown }).from;
      if (typeof value === 'string' && typeof from === 'number' && Number.isFinite(from)) next[key] = { value, from };
    }
    return next;
  } catch {
    return {};
  }
}

function saveListingEdits(farmSlug: string | null, edits: Record<string, ListingEdit>) {
  if (!farmSlug) return;
  try {
    if (Object.keys(edits).length === 0) window.sessionStorage.removeItem(EDITS_PREFIX + farmSlug);
    else window.sessionStorage.setItem(EDITS_PREFIX + farmSlug, JSON.stringify(edits));
  } catch {
    // sessionStorage may be unavailable
  }
}

const MAX_AMOUNT = 99999999.99;

function priceProblem(price: number): string | null {
  if (!Number.isFinite(price) || price <= 0) return 'El precio tiene que ser mayor que cero.';
  if (price > MAX_AMOUNT) return 'Ese precio es demasiado alto.';
  if (Math.abs(price * 100 - Math.round(price * 100)) > 1e-6) return 'Escribe el precio con hasta dos decimales.';
  return null;
}

// Shoppers add harvest in whole steps.
function stockProblem(stock: number): string | null {
  if (!Number.isFinite(stock) || stock < 0) return 'Escribe una cantidad de cero o más.';
  if (!Number.isInteger(stock)) return 'Escribe una cantidad entera, sin decimales.';
  if (stock > MAX_AMOUNT) return 'Esa cantidad es demasiado alta.';
  return null;
}

function hasChanges(saved: Listing, patch: Partial<Listing>): boolean {
  if (patch.stock != null && Number(saved.stock) !== patch.stock) return false;
  if (patch.base_price != null && Number(saved.base_price) !== patch.base_price) return false;
  if (patch.freshness_grade != null && saved.freshness_grade !== patch.freshness_grade) return false;
  if (patch.active != null && saved.active !== patch.active) return false;
  return true;
}

export function ProducerListings({ farmSlug, pending }: { farmSlug: string | null; pending: boolean }) {
  const { reload, getFarmBySlug } = useCatalog();
  const { ensureSession } = useProfile();
  const [rows, setRows] = useState<Listing[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(() => readListingDraft(farmSlug).name);
  const [kind, setKind] = useState<ProduceKind>(() => readListingDraft(farmSlug).kind);
  const [price, setPrice] = useState(() => readListingDraft(farmSlug).price);
  const [stock, setStock] = useState(() => readListingDraft(farmSlug).stock);
  const [unit, setUnit] = useState<ListingUnit>(() => readListingDraft(farmSlug).unit);
  const [grade, setGrade] = useState<FreshnessGrade>(() => readListingDraft(farmSlug).grade);

  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingRows, setLoadingRows] = useState(true);
  const loadedRef = useRef(false);
  const loadId = useRef(0);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState('');
  const [published, setPublished] = useState<string | null>(null);
  // Reused when a publication may have been saved without an answer.
  const pendingId = useRef('');
  // What the farmer is typing, kept while the list refreshes underneath.
  const [edits, setEdits] = useState<Record<string, ListingEdit>>(() => readListingEdits(farmSlug));
  const editValue = (key: string, current: number) => edits[key]?.value ?? String(Number(current));
  const setEdit = (key: string, value: string, current: number) => setEdits(all => ({
    ...all,
    [key]: { value, from: all[key]?.from ?? Number(current) },
  }));
  const dropEdits = (id: string, fields: ('price' | 'stock')[] = ['price', 'stock']) => setEdits(all => {
    const next = { ...all };
    for (const field of fields) delete next[`${field}-${id}`];
    return next;
  });
  const [rowNote, setRowNote] = useState<{ id: string; message: string; failed: boolean } | null>(null);

  const load = async () => {
    if (!farmSlug) {
      setLoadingRows(false);
      return;
    }
    const request = ++loadId.current;
    const { data, error: queryError } = await neon
      .from('products')
      .select('id, name, kind, stock, base_price, unit, freshness_grade, active')
      .eq('farm_slug', farmSlug)
      .order('name');
    if (request !== loadId.current) return;
    setLoadingRows(false);
    if (queryError) {
      if (!loadedRef.current) setLoadError(errorText(queryError, 'Inténtalo de nuevo en un momento.'));
      return;
    }
    loadedRef.current = true;
    setLoadError(null);
    setRows((data ?? []) as Listing[]);
  };

  useEffect(() => { void load(); }, [farmSlug]);
  useEffect(() => {
    saveListingDraft(farmSlug, { name, kind, price, stock, unit, grade });
  }, [farmSlug, name, kind, price, stock, unit, grade]);
  useEffect(() => {
    saveListingEdits(farmSlug, edits);
  }, [farmSlug, edits]);
  useRefreshOnVisible(() => { void load(); }, Boolean(farmSlug) && !pending);
  useRefreshWhileVisible(() => { void load(); }, Boolean(farmSlug) && !pending);
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => subscribeOrderChanged(() => { void loadRef.current(); }), []);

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
    if (busyRef.current) return;
    const fail = (message: string) => setRowNote({ id: row.id, message, failed: true });
    setRowNote(null);
    const problem = (patch.base_price != null ? priceProblem(patch.base_price) : null)
      ?? (patch.stock != null ? stockProblem(patch.stock) : null);
    if (problem) {
      fail(problem);
      return;
    }
    busyRef.current = true;
    setBusy(row.id);
    try {
      if (!(await ensureSession())) {
        fail('Tu sesión terminó. Entra otra vez para cambiar la cosecha.');
        return;
      }
      const update = neon.from('products').update(patch).eq('id', row.id);
      // Only replace the quantity the farmer saw, so a reservation made meanwhile is kept.
      const guarded = patch.stock != null ? update.eq('stock', Number(row.stock)) : update;
      const { data, error: updateError } = await guarded.select('id');
      if (updateError) {
        // The change may have been saved even though the answer never arrived.
        const { data: saved } = await neon
          .from('products')
          .select('id, name, kind, stock, base_price, unit, freshness_grade, active')
          .eq('id', row.id)
          .maybeSingle();
        if (!saved || !hasChanges(saved as Listing, patch)) {
          fail(errorText(updateError, 'No se pudo guardar la cosecha.'));
          return;
        }
      } else if (!data || data.length === 0) {
        if (patch.stock != null) {
          dropEdits(row.id, ['stock']);
          fail('La cantidad cambió mientras editabas. Revisa la cantidad actual y guarda otra vez.');
        } else {
          fail('No se pudo guardar la cosecha.');
        }
        await Promise.all([load(), reload()]);
        return;
      }
      // Drop any list refresh that started before this change.
      loadId.current += 1;
      setRows(current => current.map(item => item.id === row.id ? { ...item, ...patch } : item));
      if (patch.base_price != null || patch.stock != null) dropEdits(row.id);
      setRowNote({ id: row.id, message: 'Guardamos el cambio.', failed: false });
      await Promise.all([load(), reload()]);
    } catch (err) {
      fail(errorText(err, 'No se pudo guardar la cosecha.'));
    } finally {
      busyRef.current = false;
      setBusy('');
    }
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!farmSlug || busyRef.current) return;
    setError(null);
    setPublished(null);
    const nextPrice = Number(price);
    const nextStock = stock.trim() === '' ? NaN : Number(stock);
    const problem = !name.trim() ? 'Escribe el nombre del producto.' : priceProblem(nextPrice) ?? stockProblem(nextStock);
    if (problem) {
      setError(problem);
      return;
    }
    busyRef.current = true;
    setBusy('nueva');
    try {
      if (!(await ensureSession())) {
        setError('Tu sesión terminó. Entra otra vez para publicar.');
        return;
      }
      const retrying = Boolean(pendingId.current);
      const id = pendingId.current || `${kind}-${farmSlug}-${Date.now()}`;
      const listing = {
        farm_slug: farmSlug,
        kind,
        name: name.trim(),
        base_price: nextPrice,
        unit,
        stock: nextStock,
        ...gradeFields(grade),
        active: true,
        organic: getFarmBySlug(farmSlug)?.organic ?? false,
      };
      const { error: insertError } = await neon.from('products').insert({ id, ...listing });
      if (insertError) {
        const exists = retrying && insertError.code === '23505';
        if (exists) {
          const { error: updateError } = await neon.from('products').update(listing).eq('id', id);
          if (updateError) {
            setError(errorText(updateError, 'No se pudo publicar la cosecha.'));
            return;
          }
        } else {
          const { data: saved, error: checkError } = await neon.from('products').select('id').eq('id', id).maybeSingle();
          if (!saved) {
            pendingId.current = checkError ? id : '';
            setError(errorText(insertError, 'No se pudo publicar la cosecha.'));
            return;
          }
        }
      }
      pendingId.current = '';
      setPublished(`${name.trim()} ya está en el mercado.`);
      setName('');
      await Promise.all([load(), reload()]);
    } catch (err) {
      setError(errorText(err, 'No se pudo publicar la cosecha.'));
    } finally {
      busyRef.current = false;
      setBusy('');
    }
  };

  useAnchorScroll(!pending, '#publicar');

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
    <section id="publicar" className="container" style={{ marginBottom: 32, scrollMarginTop: 'var(--scroll-under-chrome)' }}>
      <h2 className="section-title" style={{ marginBottom: 16 }}>Publicar cosecha</h2>
      <form onSubmit={onSubmit} noValidate className="card card-pad" style={{ display: 'grid', gap: 12 }}>
        <div className="field">
          <label className="field-label" htmlFor="listing-name">Producto</label>
          <input id="listing-name" className="field-input" disabled={busy === 'nueva'} maxLength={80} value={name} onChange={e => setName(e.target.value)} required />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="listing-kind">Cultivo</label>
          <select id="listing-kind" className="field-select" disabled={busy === 'nueva'} value={kind} onChange={e => setKind(e.target.value as ProduceKind)}>
            {categories.map(c => <option key={c.kind} value={c.kind}>{c.label}</option>)}
          </select>
        </div>
        <div className="listing-fields">
          <div className="field">
            <label className="field-label" htmlFor="listing-price">Precio</label>
            <input id="listing-price" className="field-input" disabled={busy === 'nueva'} type="number" inputMode="decimal" min="0.01" step="0.01" value={price} onChange={e => setPrice(e.target.value)} required />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="listing-stock">Cantidad</label>
            <input id="listing-stock" className="field-input" disabled={busy === 'nueva'} type="number" inputMode="numeric" min="0" step="1" value={stock} onChange={e => setStock(e.target.value)} required />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="listing-unit">Unidad</label>
            <select id="listing-unit" className="field-select" disabled={busy === 'nueva'} value={unit} onChange={e => setUnit(e.target.value as typeof unit)}>
              <option value="lb">lb</option>
              <option value="u">unidad</option>
              <option value="racimo">racimo</option>
              <option value="manojo">manojo</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="listing-grade">Frescura</label>
          <select id="listing-grade" className="field-select" disabled={busy === 'nueva'} value={grade} onChange={e => setGrade(e.target.value as FreshnessGrade)}>
            <option value="A">Grado A</option>
            <option value="B">Grado B</option>
            <option value="C">Consumo inmediato</option>
          </select>
          {grade === 'C' && !priceProblem(Number(price)) && (
            <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--muted)' }}>
              Consumo inmediato baja el precio un 30%: se vende a ${(Math.round(Number(price) * 0.7 * 100) / 100).toFixed(2)}/{priceUnitLabel(unit)}.
            </p>
          )}
        </div>
        {error && <p role="alert" style={{ color: 'var(--tierra)', margin: 0 }}>{error}</p>}
        {published && <p role="status" style={{ color: 'var(--savia)', margin: 0 }}>{published}</p>}
        <button type="submit" className="btn btn-primary" disabled={Boolean(busy)}>
          {busy === 'nueva' ? 'Publicando…' : 'Publicar en el mercado'}
        </button>
      </form>

      <div style={{ display: 'grid', gap: 8, marginTop: 16 }}>
        {loadingRows ? (
          <div className="card card-pad" style={{ color: 'var(--muted)' }}>Cargando tu cosecha…</div>
        ) : loadError ? (
          <div className="card card-pad">
            <p style={{ margin: '0 0 4px', fontWeight: 600 }}>No pudimos cargar tu cosecha.</p>
            <p style={{ margin: '0 0 12px', color: 'var(--tierra)' }}>{loadError}</p>
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 44 }}
              onClick={() => {
                setLoadingRows(true);
                void load();
              }}
            >
              Intentar de nuevo
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="card card-pad" style={{ color: 'var(--muted)' }}>Aún no has publicado cosecha.</div>
        ) : null}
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
                  aria-label={`Precio de ${row.name}`}
                  className="field-input"
                  type="number"
                  inputMode="decimal"
                  disabled={busy === row.id}
                  min="0.01"
                  step="0.01"
                  value={editValue(`price-${row.id}`, row.base_price)}
                  onChange={event => setEdit(`price-${row.id}`, event.target.value, row.base_price)}
                  id={`price-${row.id}`}
                />
              </label>
              <label className="field" style={{ margin: 0 }}>
                <span className="field-label">Cantidad</span>
                <input
                  aria-label={`Cantidad de ${row.name}`}
                  className="field-input"
                  type="number"
                  inputMode="numeric"
                  disabled={busy === row.id}
                  min="0"
                  step="1"
                  value={editValue(`stock-${row.id}`, row.stock)}
                  onChange={event => setEdit(`stock-${row.id}`, event.target.value, row.stock)}
                  id={`stock-${row.id}`}
                />
              </label>
              <label className="field" style={{ margin: 0 }}>
                <span className="field-label">Frescura</span>
                <select
                  className="field-select"
                  value={row.freshness_grade}
                  aria-label={`Frescura de ${row.name}`}
                  disabled={Boolean(busy)}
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
                disabled={Boolean(busy)}
                onClick={() => {
                  const priceEdit = edits[`price-${row.id}`];
                  const stockEdit = edits[`stock-${row.id}`];
                  const read = (value: string) => value.trim() === '' ? NaN : Number(value);
                  const patch: Partial<Listing> = {};
                  if (priceEdit && read(priceEdit.value) !== Number(row.base_price)) patch.base_price = read(priceEdit.value);
                  if (stockEdit && read(stockEdit.value) !== Number(row.stock)) {
                    if (stockEdit.from !== Number(row.stock)) {
                      dropEdits(row.id, ['stock']);
                      setRowNote({ id: row.id, message: 'La cantidad cambió mientras editabas. Revisa la cantidad actual y guarda otra vez.', failed: true });
                      return;
                    }
                    patch.stock = read(stockEdit.value);
                  }
                  if (Object.keys(patch).length === 0) {
                    dropEdits(row.id);
                    setRowNote({ id: row.id, message: 'No hay cambios que guardar.', failed: false });
                    return;
                  }
                  void saveRow(row, patch);
                }}
              >
                {busy === row.id ? 'Guardando…' : 'Guardar'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={Boolean(busy)}
                onClick={() => {
                  if (row.active && !window.confirm('¿Ocultar esta cosecha del mercado?')) return;
                  void saveRow(row, { active: !row.active });
                }}
              >
                {row.active ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
            {rowNote?.id === row.id && (
              <p role={rowNote.failed ? 'alert' : 'status'} style={{ margin: 0, fontSize: 14, color: rowNote.failed ? 'var(--tierra)' : 'var(--savia)' }}>
                {rowNote.message}
              </p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
