import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from 'react';
import type { Farm } from '../data/farms';
import type { PickupPoint } from '../data/pickup-points';
import type { Product } from '../data/products';
import { mapFarm, mapPickup, mapProduct } from '../lib/catalogMap';
import { authErrorMessage, neon, neonConfigured } from '../lib/neon';
import { useRefreshOnVisible, useRefreshWhileVisible } from '../lib/useRefreshOnVisible';
import { subscribeOrderChanged } from '../lib/orderSync';

export type CatalogProduct = Product & { stock: number; active: boolean };

type CatalogState = {
  farms: Farm[];
  products: CatalogProduct[];
  pickupPoints: PickupPoint[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  getFarmBySlug: (slug: string) => Farm | undefined;
  getProductById: (id: string) => CatalogProduct | undefined;
  getProductsByFarm: (farmSlug: string) => CatalogProduct[];
  getPickupById: (id: string) => PickupPoint | undefined;
};

const CatalogCtx = createContext<CatalogState | null>(null);

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [pickupPoints, setPickupPoints] = useState<PickupPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    const id = ++requestId.current;
    if (!neonConfigured) {
      setError('Falta configurar la base de datos.');
      setLoading(false);
      return;
    }
    if (!loadedOnce.current) setLoading(true);
    const [farmRes, productRes, pickupRes] = await Promise.all([
      neon.from('farms').select('*').eq('published', true).order('name'),
      neon.from('products').select('*').eq('active', true).order('name'),
      neon.from('pickup_points').select('*').order('name'),
    ]);
    if (id !== requestId.current) return;
    const firstError = farmRes.error || productRes.error || pickupRes.error;
    if (firstError) {
      // Keep the harvest already on screen if a later refresh fails.
      if (!loadedOnce.current) setError(authErrorMessage(firstError));
      setLoading(false);
      return;
    }
    const nextFarms = (farmRes.data ?? []).map(mapFarm);
    const published = new Set(nextFarms.map(farm => farm.slug));
    setFarms(nextFarms);
    // Harvest from a farm that is not published cannot be reserved.
    setProducts((productRes.data ?? []).map(mapProduct).filter(product => published.has(product.farmSlug)));
    setPickupPoints((pickupRes.data ?? []).map(mapPickup));
    setError(null);
    loadedOnce.current = true;
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);
  useRefreshOnVisible(() => { void reload(); });
  useRefreshWhileVisible(() => { void reload(); });
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  useEffect(() => subscribeOrderChanged(() => { void reloadRef.current(); }), []);

  const value = useMemo<CatalogState>(() => ({
    farms,
    products,
    pickupPoints,
    loading,
    error,
    reload,
    getFarmBySlug: slug => farms.find(f => f.slug === slug),
    getProductById: id => products.find(p => p.id === id),
    getProductsByFarm: farmSlug => products.filter(p => p.farmSlug === farmSlug),
    getPickupById: id => pickupPoints.find(p => p.id === id),
  }), [farms, products, pickupPoints, loading, error, reload]);

  return <CatalogCtx.Provider value={value}>{children}</CatalogCtx.Provider>;
}

export function useCatalog(): CatalogState {
  const ctx = useContext(CatalogCtx);
  if (!ctx) throw new Error('useCatalog must be used within a CatalogProvider');
  return ctx;
}
