import {
  createContext, useContext, useEffect, useMemo, useState, useCallback,
  type ReactNode,
} from 'react';
import { effectivePrice } from '../data/products';
import { useCatalog } from '../catalog/CatalogContext';

const STORAGE_KEY = 'dlm:cart:v1';

export type CartLine = { productId: string; qty: number };

type CartState = {
  lines: CartLine[];
  add: (productId: string, qty?: number) => void;
  remove: (productId: string) => void;
  setQty: (productId: string, qty: number) => void;
  clear: () => void;
  itemCount: number;
  subtotal: number;
  notice: string | null;
  announce: (message: string) => void;
  dismissNotice: () => void;
};

const CartCtx = createContext<CartState | null>(null);

function readInitial(): CartLine[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (l): l is CartLine =>
        l && typeof l.productId === 'string' && typeof l.qty === 'number' && l.qty > 0
    );
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { getProductById, products, loading, error } = useCatalog();
  const [lines, setLines] = useState<CartLine[]>(readInitial);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      // storage may be unavailable (private mode); fail silently
    }
  }, [lines]);

  const add = useCallback((productId: string, qty: number = 1) => {
    const stock = getProductById(productId)?.stock;
    setLines(prev => {
      const existing = prev.find(l => l.productId === productId);
      const nextQty = (existing?.qty ?? 0) + qty;
      const capped = stock == null ? nextQty : Math.min(nextQty, stock);
      if (capped <= 0) return prev;
      if (existing) {
        return prev.map(l => l.productId === productId ? { ...l, qty: capped } : l);
      }
      return [...prev, { productId, qty: capped }];
    });
  }, [getProductById]);

  const remove = useCallback((productId: string) => {
    setLines(prev => prev.filter(l => l.productId !== productId));
  }, []);

  const setQty = useCallback((productId: string, qty: number) => {
    const stock = getProductById(productId)?.stock;
    setLines(prev => {
      if (qty <= 0) return prev.filter(l => l.productId !== productId);
      const capped = stock == null ? qty : Math.min(qty, stock);
      return prev.map(l => l.productId === productId ? { ...l, qty: capped } : l);
    });
  }, [getProductById]);

  const clear = useCallback(() => setLines([]), []);
  const announce = useCallback((message: string) => setNotice(message), []);
  const dismissNotice = useCallback(() => setNotice(null), []);

  useEffect(() => {
    if (loading || error || products.length === 0) return;
    setLines(prev => {
      let changed = false;
      const next: CartLine[] = [];
      for (const line of prev) {
        const product = getProductById(line.productId);
        if (!product || product.stock <= 0) {
          changed = true;
          continue;
        }
        if (line.qty > product.stock) {
          changed = true;
          next.push({ ...line, qty: product.stock });
          continue;
        }
        next.push(line);
      }
      if (changed) {
        setNotice('Actualizamos tu carrito porque cambió la cosecha disponible.');
      }
      return changed ? next : prev;
    });
  }, [loading, error, products, getProductById]);

  const { itemCount, subtotal } = useMemo(() => {
    let count = 0;
    let total = 0;
    for (const l of lines) {
      count += l.qty;
      const p = getProductById(l.productId);
      if (p) total += effectivePrice(p) * l.qty;
    }
    return { itemCount: count, subtotal: total };
  }, [lines, getProductById]);

  const value: CartState = { lines, add, remove, setQty, clear, itemCount, subtotal, notice, announce, dismissNotice };
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

export function useCart(): CartState {
  const ctx = useContext(CartCtx);
  if (!ctx) throw new Error('useCart must be used within a CartProvider');
  return ctx;
}
