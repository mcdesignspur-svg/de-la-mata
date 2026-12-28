import {
  createContext, useContext, useEffect, useMemo, useRef, useState, useCallback,
  type ReactNode,
} from 'react';
import { effectivePrice, formatQty } from '../data/products';
import { useCatalog } from '../catalog/CatalogContext';

const STORAGE_KEY = 'dlm:cart:v1';

export type CartLine = { productId: string; qty: number };

export function readStoredCart(): CartLine[] {
  return readInitial();
}

type CartState = {
  lines: CartLine[];
  add: (productId: string, qty?: number) => void;
  remove: (productId: string) => void;
  setQty: (productId: string, qty: number) => void;
  clear: () => void;
  emptiedInOtherTab: boolean;
  itemCount: number;
  subtotal: number;
  notice: string | null;
  noticeKind: 'added' | 'info' | null;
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

function persist(lines: CartLine[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // storage may be unavailable (private mode); fail silently
  }
}

function latestLines(fallback: CartLine[]): CartLine[] {
  if (typeof window === 'undefined') return fallback;
  try {
    if (window.localStorage.getItem(STORAGE_KEY) == null) return fallback;
    return readInitial();
  } catch {
    return fallback;
  }
}

function withCartLock(run: () => void) {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    void navigator.locks.request('dlm-cart', run);
    return;
  }
  run();
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { getProductById, products, loading, error } = useCatalog();
  const [lines, setLines] = useState<CartLine[]>(readInitial);
  const [emptiedInOtherTab, setEmptiedInOtherTab] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeKind, setNoticeKind] = useState<'added' | 'info' | null>(null);

  const clearNotice = () => {
    setNotice(null);
    setNoticeKind(null);
  };
  const linesRef = useRef(lines);
  linesRef.current = lines;

  const remember = (next: CartLine[]) => {
    linesRef.current = next;
    persist(next);
    setEmptiedInOtherTab(false);
    setLines(next);
  };

  const sayInCart = (productId: string, qty: number) => {
    const product = getProductById(productId);
    if (!product || qty <= 0) return;
    setNotice(`${product.name} · ${formatQty(qty, product.unit)} en el carrito.`);
    setNoticeKind('added');
  };

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const next = readInitial();
      if (next.length > 0) setEmptiedInOtherTab(false);
      else if (linesRef.current.length > 0) setEmptiedInOtherTab(true);
      linesRef.current = next;
      setLines(next);
    };
    const ended = () => {
      linesRef.current = [];
      setEmptiedInOtherTab(false);
      setLines([]);
      clearNotice();
    };
    window.addEventListener('storage', sync);
    window.addEventListener('dlm:session-ended', ended);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('dlm:session-ended', ended);
    };
  }, []);

  const add = useCallback((productId: string, qty: number = 1) => {
    withCartLock(() => {
      const product = getProductById(productId);
      const stock = product?.stock;
      const prev = latestLines(linesRef.current);
      const existing = prev.find(l => l.productId === productId);
      const current = existing?.qty ?? 0;
      const capped = stock == null ? current + qty : Math.min(current + qty, stock);
      if (capped <= 0 || capped <= current) return;
      remember(existing
        ? prev.map(l => l.productId === productId ? { ...l, qty: capped } : l)
        : [...prev, { productId, qty: capped }]);
      sayInCart(productId, capped);
    });
  }, [getProductById]);

  const remove = useCallback((productId: string) => {
    withCartLock(() => {
      remember(latestLines(linesRef.current).filter(l => l.productId !== productId));
      clearNotice();
    });
  }, []);

  const setQty = useCallback((productId: string, qty: number) => {
    withCartLock(() => {
      const stock = getProductById(productId)?.stock;
      const prev = latestLines(linesRef.current);
      if (!prev.some(l => l.productId === productId)) return;
      if (qty <= 0) {
        remember(prev.filter(l => l.productId !== productId));
        clearNotice();
        return;
      }
      const capped = stock == null ? qty : Math.min(qty, stock);
      remember(prev.map(l => l.productId === productId ? { ...l, qty: capped } : l));
      sayInCart(productId, capped);
    });
  }, [getProductById]);

  const clear = useCallback(() => {
    withCartLock(() => {
      remember([]);
      clearNotice();
    });
  }, []);
  const announce = useCallback((message: string) => {
    setNotice(message);
    setNoticeKind('info');
  }, []);
  const dismissNotice = useCallback(() => {
    setNotice(null);
    setNoticeKind(null);
  }, []);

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
        linesRef.current = next;
        persist(next);
        setEmptiedInOtherTab(false);
        setNotice('Actualizamos tu carrito porque cambió la cosecha disponible.');
        setNoticeKind('info');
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

  const value: CartState = { lines, emptiedInOtherTab, add, remove, setQty, clear, itemCount, subtotal, notice, noticeKind, announce, dismissNotice };
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

export function useCart(): CartState {
  const ctx = useContext(CartCtx);
  if (!ctx) throw new Error('useCart must be used within a CartProvider');
  return ctx;
}
