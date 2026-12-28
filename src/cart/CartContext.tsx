import {
  createContext, useContext, useEffect, useMemo, useRef, useState, useCallback,
  type ReactNode,
} from 'react';
import { effectivePrice, formatQty } from '../data/products';
import { useCatalog } from '../catalog/CatalogContext';

const STORAGE_KEY = 'dlm:cart:v1';

export type CartLine = { productId: string; qty: number };

const TIP_KEY = 'dlm:aporte:v1';
export const TIP_OPTIONS = [0, 2, 5, 10];

/** The contribution chosen for this cart, kept while the person looks around the site. */
export function readTipChoice(): number {
  try {
    const value = Number(window.sessionStorage.getItem(TIP_KEY) ?? '0');
    return TIP_OPTIONS.includes(value) ? value : 0;
  } catch {
    return 0;
  }
}

export function saveTipChoice(value: number) {
  try {
    if (value > 0 && TIP_OPTIONS.includes(value)) window.sessionStorage.setItem(TIP_KEY, String(value));
    else window.sessionStorage.removeItem(TIP_KEY);
  } catch {
    // sessionStorage may be unavailable
  }
}

/** The cart as last saved, or the one on screen when the browser cannot store it. */
export function readStoredCart(fallback: CartLine[]): CartLine[] {
  return latestLines(fallback);
}

type CartState = {
  lines: CartLine[];
  add: (productId: string, qty?: number) => void;
  remove: (productId: string) => void;
  setQty: (productId: string, qty: number) => void;
  clear: () => void;
  refill: (next: CartLine[], note?: string) => void;
  emptiedInOtherTab: boolean;
  itemCount: number;
  subtotal: number;
  notice: string | null;
  noticeKind: 'added' | 'info' | null;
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
    const seen = new Set<string>();
    return parsed.filter(
      (l): l is CartLine => {
        if (!l || typeof l.productId !== 'string' || !Number.isFinite(l.qty) || l.qty <= 0 || seen.has(l.productId)) return false;
        seen.add(l.productId);
        return true;
      }
    );
  } catch {
    return [];
  }
}

let storageFailed = false;

function persist(lines: CartLine[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    storageFailed = false;
  } catch {
    // storage may be unavailable (private mode); keep the cart in memory
    storageFailed = true;
  }
}

function latestLines(fallback: CartLine[]): CartLine[] {
  if (typeof window === 'undefined' || storageFailed) return fallback;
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
    if (next.length === 0) saveTipChoice(0);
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
      if (next.length === 0) saveTipChoice(0);
      if (next.length > 0) setEmptiedInOtherTab(false);
      else if (linesRef.current.length > 0) setEmptiedInOtherTab(true);
      linesRef.current = next;
      setLines(next);
    };
    const ended = () => {
      saveTipChoice(0);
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
  const refill = useCallback((wanted: CartLine[], note?: string) => {
    withCartLock(() => {
      const next = [...latestLines(linesRef.current)];
      for (const line of wanted) {
        const stock = getProductById(line.productId)?.stock;
        const qty = stock == null ? line.qty : Math.min(line.qty, stock);
        if (qty <= 0) continue;
        const index = next.findIndex(l => l.productId === line.productId);
        if (index >= 0) next[index] = { productId: line.productId, qty };
        else next.push({ productId: line.productId, qty });
      }
      remember(next);
      if (note) {
        setNotice(note);
        setNoticeKind('info');
      } else {
        clearNotice();
      }
    });
  }, [getProductById]);
  const dismissNotice = useCallback(() => {
    setNotice(null);
    setNoticeKind(null);
  }, []);

  const knownNames = useRef(new Map<string, string>());
  useEffect(() => {
    if (loading || error) return;
    const prev = latestLines(linesRef.current);
    const next: CartLine[] = [];
    const changes: string[] = [];
    for (const line of prev) {
      const product = getProductById(line.productId);
      if (!product || product.stock <= 0) {
        const name = product?.name ?? knownNames.current.get(line.productId);
        changes.push(name ? `quitamos ${name}` : 'quitamos un producto que ya no está');
        continue;
      }
      if (line.qty > product.stock) {
        changes.push(`bajamos ${product.name} a ${formatQty(product.stock, product.unit)}`);
        next.push({ ...line, qty: product.stock });
        continue;
      }
      next.push(line);
    }
    for (const product of products) knownNames.current.set(product.id, product.name);
    if (changes.length === 0) return;
    remember(next);
    const shown = changes.slice(0, 2);
    const more = changes.length - shown.length;
    if (more > 0) shown.push(more === 1 ? 'ajustamos otro producto' : `ajustamos ${more} productos más`);
    setNotice(`Cambió la cosecha disponible: ${shown.join(', ')}.`);
    setNoticeKind('info');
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

  const value: CartState = { lines, emptiedInOtherTab, add, remove, setQty, clear, refill, itemCount, subtotal, notice, noticeKind, dismissNotice };
  return <CartCtx.Provider value={value}>{children}</CartCtx.Provider>;
}

export function useCart(): CartState {
  const ctx = useContext(CartCtx);
  if (!ctx) throw new Error('useCart must be used within a CartProvider');
  return ctx;
}
