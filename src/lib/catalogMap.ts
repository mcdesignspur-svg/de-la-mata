import type { Farm } from '../data/farms';
import type { PickupPoint } from '../data/pickup-points';
import type { FreshnessGrade, Product } from '../data/products';
import type { ProduceKind } from '../components/primitives';

type FarmRow = {
  slug: string;
  name: string;
  farmer: string;
  bio: string;
  region: string;
  barrio: string;
  distance_mi: number | string;
  rating: number | string;
  reviews: number;
  cuerdas: number | string;
  crops: number;
  harvests: number;
  organic: boolean;
  tier: 'bonafide' | 'patio';
  since: number;
  generation: number;
  in_harvest: Farm['inHarvest'] | string;
  story: string;
};

type ProductRow = {
  id: string;
  farm_slug: string;
  kind: string;
  name: string;
  base_price: number | string;
  unit: Product['unit'];
  organic: boolean;
  stock: number | string;
  freshness_grade: FreshnessGrade;
  freshness_note: string;
  harvested_hours_ago: number;
  price_multiplier: number | string;
  active: boolean;
  created_at?: string;
};

type PickupRow = {
  id: string;
  name: string;
  type: PickupPoint['type'];
  street: string;
  town: string;
  distance_mi: number | string;
  schedule: string;
  farm_count: number;
  open: boolean;
  map_x: number | string;
  map_y: number | string;
};

function num(value: number | string): number {
  return typeof value === 'number' ? value : Number(value);
}

export function mapFarm(row: FarmRow): Farm {
  const harvest = typeof row.in_harvest === 'string' ? JSON.parse(row.in_harvest) : row.in_harvest;
  return {
    slug: row.slug,
    name: row.name,
    farmer: row.farmer,
    bio: row.bio,
    region: row.region,
    barrio: row.barrio,
    distanceMi: num(row.distance_mi),
    rating: num(row.rating),
    reviews: row.reviews,
    cuerdas: num(row.cuerdas),
    crops: row.crops,
    harvests: row.harvests,
    organic: row.organic,
    tier: row.tier,
    since: row.since,
    generation: row.generation,
    inHarvest: Array.isArray(harvest) ? harvest : [],
    story: row.story,
  };
}

export function mapProduct(row: ProductRow): Product & { stock: number; active: boolean } {
  return {
    id: row.id,
    kind: row.kind as ProduceKind,
    name: row.name,
    farmSlug: row.farm_slug,
    basePrice: num(row.base_price),
    unit: row.unit,
    organic: row.organic,
    stock: num(row.stock),
    active: row.active,
    createdAt: row.created_at,
    freshness: {
      grade: row.freshness_grade,
      note: row.freshness_note,
      harvestedHoursAgo: row.harvested_hours_ago,
      priceMultiplier: num(row.price_multiplier),
    },
  };
}

export function mapPickup(row: PickupRow): PickupPoint {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    street: row.street,
    town: row.town,
    distanceMi: num(row.distance_mi),
    schedule: row.schedule,
    farmCount: row.farm_count,
    open: row.open,
    mapX: num(row.map_x),
    mapY: num(row.map_y),
  };
}
