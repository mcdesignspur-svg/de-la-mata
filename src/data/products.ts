import type { ProduceKind } from '../components/primitives';

export type FreshnessGrade = 'A' | 'B' | 'C';

export type Freshness = {
  /**
   * Grade the farmer assigns when publishing the harvest:
   *   A — recién cortado
   *   B — esta semana
   *   C — consumo inmediato, descuento por madurez
   */
  grade: FreshnessGrade;
  /** Label shown on the product card, derived from the grade */
  note: string;
  /** Hours recorded with the grade. The market does not show a clock time. */
  harvestedHoursAgo: number;
  /** Price multiplier for the grade (A and B stay at 1; C is discounted) */
  priceMultiplier: number;
};

export type Product = {
  id: string;
  kind: ProduceKind;
  name: string;
  farmSlug: string;
  /** base price in dollars per unit (before freshness multiplier) */
  basePrice: number;
  unit: 'lb' | 'u' | 'racimo' | 'manojo';
  organic: boolean;
  freshness: Freshness;
  /** When the listing was recorded. Used to age notes like “hoy” and “ayer”. */
  createdAt?: string;
};

export const products: Product[] = [
  {
    id: 'aguacate-robles', kind: 'aguacate', name: 'Aguacate criollo',
    farmSlug: 'hacienda-los-robles', basePrice: 3.50, unit: 'lb', organic: true,
    freshness: { grade: 'A', note: 'cortado hoy 6am', harvestedHoursAgo: 6, priceMultiplier: 1.0 },
  },
  {
    id: 'platano-tito', kind: 'platano', name: 'Plátano maduro',
    farmSlug: 'conuco-don-tito', basePrice: 0.75, unit: 'u', organic: false,
    freshness: { grade: 'B', note: 'cortado ayer', harvestedHoursAgo: 28, priceMultiplier: 1.0 },
  },
  {
    id: 'cafe-utuado', kind: 'cafe', name: 'Café de altura',
    farmSlug: 'hacienda-utuado', basePrice: 18.00, unit: 'lb', organic: true,
    freshness: { grade: 'A', note: 'tostado el 18', harvestedHoursAgo: 60, priceMultiplier: 1.0 },
  },
  {
    id: 'yautia-ceiba', kind: 'yautia', name: 'Yautía blanca',
    farmSlug: 'batey-la-ceiba', basePrice: 2.80, unit: 'lb', organic: true,
    freshness: { grade: 'B', note: 'cosechada ayer', harvestedHoursAgo: 30, priceMultiplier: 1.0 },
  },
  {
    id: 'mango-robles', kind: 'mango', name: 'Mango mayagüezano',
    farmSlug: 'hacienda-los-robles', basePrice: 1.20, unit: 'u', organic: true,
    freshness: { grade: 'C', note: 'maduro · consumir hoy', harvestedHoursAgo: 72, priceMultiplier: 0.7 },
  },
  {
    id: 'calabaza-ceiba', kind: 'calabaza', name: 'Calabaza criolla',
    farmSlug: 'batey-la-ceiba', basePrice: 4.50, unit: 'u', organic: true,
    freshness: { grade: 'A', note: 'cosechada hoy', harvestedHoursAgo: 4, priceMultiplier: 1.0 },
  },
  {
    id: 'lechuga-tito', kind: 'lechuga', name: 'Lechuga del campo',
    farmSlug: 'conuco-don-tito', basePrice: 2.50, unit: 'u', organic: false,
    freshness: { grade: 'A', note: 'cortada hoy 7am', harvestedHoursAgo: 5, priceMultiplier: 1.0 },
  },
  {
    id: 'tomate-tito', kind: 'tomate', name: 'Tomate cherry',
    farmSlug: 'conuco-don-tito', basePrice: 5.50, unit: 'lb', organic: false,
    freshness: { grade: 'B', note: 'cortado ayer', harvestedHoursAgo: 24, priceMultiplier: 1.0 },
  },
  // Patio tier example — vecino con excedentes
  {
    id: 'quenepa-vecina', kind: 'quenepa', name: 'Quenepa criolla',
    farmSlug: 'patio-doña-luisa', basePrice: 3.00, unit: 'lb', organic: true,
    freshness: { grade: 'A', note: 'recogida hoy del árbol', harvestedHoursAgo: 3, priceMultiplier: 1.0 },
  },
];

/** Visible unit. Pounds stay lb; a counted unit is unidad or unidades. */
export function unitDisplay(unit: string, qty = 2): string {
  if (unit === 'lb') return 'lb';
  return unitNoun(unit, qty);
}

/** Price suffix. Counted units say unidad. */
export function priceUnitLabel(unit: string): string {
  return unit === 'u' ? 'unidad' : unit;
}

/** Market copy for how much of a listing is still available. */
export function stockAvailabilityLabel(stock: number, unit: string, inCart = 0): string {
  if (stock <= 0) return 'Agotado';
  if (inCart <= 0) return `${stock}\u00a0${unitDisplay(unit, stock)} ${stock === 1 ? 'disponible' : 'disponibles'}`;
  const remaining = Math.max(0, stock - inCart);
  if (remaining === 0) return `${inCart} en el carrito · no queda más`;
  return `${inCart} en el carrito · ${remaining === 1 ? 'queda' : 'quedan'} ${remaining}\u00a0${unitDisplay(unit, remaining)}`;
}

function unitNoun(unit: string, qty: number): string {
  if (unit === 'lb') return qty === 1 ? 'libra' : 'libras';
  if (unit === 'u') return qty === 1 ? 'unidad' : 'unidades';
  if (unit === 'racimo') return qty === 1 ? 'racimo' : 'racimos';
  if (unit === 'manojo') return qty === 1 ? 'manojo' : 'manojos';
  return unit;
}

/** Quantity with its unit. Without a unit, the number stays bare. */
export function formatQty(qty: number, unit?: string): string {
  if (!unit) return String(qty);
  if (unit === 'lb') return `${qty} lb`;
  return `${qty} ${unitNoun(unit, qty)}`;
}

/** Spoken step for the plus and minus controls. */
export function stepUnitPhrase(unit: string): string {
  if (unit === 'lb') return 'una libra';
  if (unit === 'racimo') return 'un racimo';
  if (unit === 'manojo') return 'un manojo';
  return 'una unidad';
}

/** Cart total named with the product unit when every line shares one. */
export function cartCountLabel(
  lines: { productId: string; qty: number }[],
  unitOf: (productId: string) => string | undefined,
): string {
  const count = lines.reduce((sum, line) => sum + line.qty, 0);
  const units = [...new Set(lines.map(line => unitOf(line.productId)).filter((unit): unit is string => Boolean(unit)))];
  if (units.length === 1) {
    const unit = units[0];
    if (unit === 'lb') return `${count} lb`;
    return `${count} ${unitNoun(unit, count)}`;
  }
  return `${count} en el carrito`;
}

/** The price the consumer pays — base times the grade multiplier, rounded to 2 decimals. */
export function effectivePrice(product: Product): number {
  return Math.round(product.basePrice * product.freshness.priceMultiplier * 100) / 100;
}

/** True when the grade is consumo inmediato and the price is discounted. */
export function isDiscounted(product: Product): boolean {
  return product.freshness.priceMultiplier < 1;
}

export function freshnessNote(grade: FreshnessGrade): string {
  if (grade === 'A') return 'recién cortado';
  if (grade === 'B') return 'esta semana';
  return 'consumo inmediato';
}

/** Card chip. A harvest older than yesterday is no longer “recién cortado”. */
export function visibleFreshnessLabel(product: Product): string {
  const grade = product.freshness.grade;
  if (grade === 'C') return freshnessNote(grade);
  const harvest = harvestInstant(product);
  const harvestDay = prDay(harvest);
  const today = prDay(new Date());
  const yesterday = prDay(new Date(Date.now() - 86400_000));
  if (grade === 'A') {
    return harvestDay === today || harvestDay === yesterday ? freshnessNote(grade) : 'grado A';
  }
  const ageMs = Date.now() - harvest.getTime();
  return ageMs <= 7 * 86400_000 ? freshnessNote(grade) : 'grado B';
}

function harvestInstant(product: Product): Date {
  const recorded = product.createdAt ? new Date(product.createdAt).getTime() : Date.now();
  const base = Number.isFinite(recorded) ? recorded : Date.now();
  return new Date(base - Math.max(0, product.freshness.harvestedHoursAgo) * 3600_000);
}

function prDay(date: Date): string {
  return date.toLocaleDateString('en-CA', { timeZone: 'America/Puerto_Rico' });
}

function dayMonth(date: Date): string {
  return date.toLocaleDateString('es-PR', {
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Puerto_Rico',
  });
}

function datedHarvestNote(note: string, harvest: Date): string {
  const verb = note.trim().split(/\s+/)[0] ?? 'Cosechado';
  const label = verb.charAt(0).toUpperCase() + verb.slice(1).toLowerCase();
  return `${label} el ${dayMonth(harvest)}`;
}

/** Harvest note, unless it only repeats the grade already on the card. */
export function visibleFreshnessNote(product: Product): string {
  const note = product.freshness.note.trim();
  if (!note) return '';
  const harvest = harvestInstant(product);
  if (note.toLowerCase() === freshnessNote(product.freshness.grade)) {
    // The chip already says this while the harvest is still recent.
    if (visibleFreshnessLabel(product) === freshnessNote(product.freshness.grade)) return '';
    return `Cosechado el ${dayMonth(harvest)}`;
  }
  // A roast day without the month goes stale as soon as the calendar moves on.
  if (/^tostado el \d{1,2}$/i.test(note)) return `Tostado el ${dayMonth(harvest)}`;
  const harvestDay = prDay(harvest);
  const today = prDay(new Date());
  const yesterday = prDay(new Date(Date.now() - 86400_000));
  if (/\bconsumir hoy\b/i.test(note)) return note.charAt(0).toUpperCase() + note.slice(1);
  if (/\bhoy\b/i.test(note) && harvestDay !== today) return datedHarvestNote(note, harvest);
  if (/\bayer\b/i.test(note) && harvestDay !== yesterday) return datedHarvestNote(note, harvest);
  return note.charAt(0).toUpperCase() + note.slice(1);
}

export function getProductById(id: string): Product | undefined {
  return products.find(p => p.id === id);
}

export function getProductsByFarm(farmSlug: string): Product[] {
  return products.filter(p => p.farmSlug === farmSlug);
}

const categoryLabels: Record<ProduceKind, string> = {
  aguacate: 'Aguacate',
  platano: 'Plátano',
  cafe: 'Café',
  yautia: 'Yautía',
  mango: 'Mango',
  quenepa: 'Quenepa',
  calabaza: 'Calabaza',
  lechuga: 'Lechuga',
  tomate: 'Tomate',
};

export const categories: { kind: ProduceKind; label: string }[] = (Object.keys(categoryLabels) as ProduceKind[])
  .map(kind => ({ kind, label: categoryLabels[kind] }));

export const freshnessMeta: Record<FreshnessGrade, { label: string; tagline: string; color: string; bg: string }> = {
  A: {
    label: 'Grado A',
    tagline: 'Recién cortado · ventana óptima',
    color: '#225A40',
    bg: '#E9F0DD',
  },
  B: {
    label: 'Grado B',
    tagline: 'Buen estado · esta semana',
    color: '#7d6a1f',
    bg: '#FAEBC2',
  },
  C: {
    label: 'Consumo inmediato',
    tagline: 'Maduro · descuento por madurez',
    color: '#8a3a1f',
    bg: '#F4D5C2',
  },
};

/** How many products a farm still has for sale. */
export function farmAvailabilityLabel(count: number): string {
  if (count === 0) return 'Sin producto disponible';
  return count === 1 ? '1 producto disponible' : `${count} productos disponibles`;
}

export function availableCountByFarm(products: { farmSlug: string; stock?: number }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const product of products) {
    if ((product.stock ?? 0) > 0) counts.set(product.farmSlug, (counts.get(product.farmSlug) ?? 0) + 1);
  }
  return counts;
}
