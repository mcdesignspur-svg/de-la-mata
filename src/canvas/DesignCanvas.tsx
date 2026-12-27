// DesignCanvas.tsx — Figma-ish design canvas wrapper.
// Warm gray grid bg + Sections + Artboards + PostIt notes.

import {
  useRef, useEffect, useCallback,
  type ReactNode, type CSSProperties,
} from 'react';
import { Link } from 'react-router-dom';

const DC = {
  bg: '#f0eee9',
  grid: 'rgba(0,0,0,0.06)',
  label: 'rgba(60,50,40,0.7)',
  title: 'rgba(40,30,20,0.85)',
  subtitle: 'rgba(60,50,40,0.6)',
  postitBg: '#fef4a8',
  postitText: '#5a4a2a',
  font: '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
};

// Safari trackpad pinch fires non-standard `gesture*` events. Type them locally
// so we don't need lib.dom updates and stay strict-mode clean.
type GestureEventLike = Event & {
  scale: number;
  clientX: number;
  clientY: number;
  preventDefault: () => void;
};

export function DesignCanvas({
  children, minScale = 0.1, maxScale = 8, style = {},
}: {
  children: ReactNode;
  minScale?: number;
  maxScale?: number;
  style?: CSSProperties;
}) {
  const vpRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const tf = useRef({ x: 0, y: 0, scale: 1 });
  const zoomBy = useRef<(factor: number) => void>(() => {});

  const apply = useCallback(() => {
    const { x, y, scale } = tf.current;
    const el = worldRef.current;
    if (el) el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
  }, []);

  useEffect(() => {
    const vp = vpRef.current;
    if (!vp) return;

    const zoomAt = (cx: number, cy: number, factor: number) => {
      const r = vp.getBoundingClientRect();
      const px = cx - r.left, py = cy - r.top;
      const t = tf.current;
      const next = Math.min(maxScale, Math.max(minScale, t.scale * factor));
      const k = next / t.scale;
      t.x = px - (px - t.x) * k;
      t.y = py - (py - t.y) * k;
      t.scale = next;
      apply();
    };

    // A physical wheel sends line-mode deltas (Firefox) or large integer pixel
    // deltas with no X component (Chrome/Safari). Trackpad scroll sends small
    // fractional deltas, often with non-zero deltaX. ctrlKey means trackpad pinch.
    const isMouseWheel = (e: WheelEvent) =>
      e.deltaMode !== 0 ||
      (e.deltaX === 0 && Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 40);

    let isGesturing = false;
    let gsBase = 1;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (isGesturing) return;
      if (e.ctrlKey) {
        zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.01));
      } else if (isMouseWheel(e)) {
        zoomAt(e.clientX, e.clientY, Math.exp(-Math.sign(e.deltaY) * 0.18));
      } else {
        tf.current.x -= e.deltaX;
        tf.current.y -= e.deltaY;
        apply();
      }
    };

    const onGestureStart = (ev: Event) => {
      const e = ev as GestureEventLike;
      e.preventDefault();
      isGesturing = true;
      gsBase = tf.current.scale;
    };
    const onGestureChange = (ev: Event) => {
      const e = ev as GestureEventLike;
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, (gsBase * e.scale) / tf.current.scale);
    };
    const onGestureEnd = (ev: Event) => {
      ev.preventDefault();
      isGesturing = false;
    };

    const fitToViewport = () => {
      if (vp.clientWidth >= 900) {
        tf.current = { x: 0, y: 0, scale: 1 };
      } else {
        const scale = Math.min(1, Math.max(minScale, (vp.clientWidth - 16) / 640));
        tf.current = { x: 8, y: 0, scale };
      }
      apply();
    };
    fitToViewport();
    window.addEventListener('resize', fitToViewport);
    zoomBy.current = (factor: number) => {
      const rect = vp.getBoundingClientRect();
      zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
    };

    let drag: { id: number; lx: number; ly: number } | null = null;
    const active = new Map<number, { x: number; y: number }>();
    let pinch: { dist: number; scale: number } | null = null;
    const pointerDistance = () => {
      const points = [...active.values()];
      if (points.length < 2) return 0;
      return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    };
    const pointerMidpoint = () => {
      const points = [...active.values()];
      return {
        x: (points[0].x + points[1].x) / 2,
        y: (points[0].y + points[1].y) / 2,
      };
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('a, button, input, select, textarea')) return;
      if (e.button !== 0 && e.button !== 1) return;
      e.preventDefault();
      vp.setPointerCapture(e.pointerId);
      active.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (active.size >= 2) {
        drag = null;
        pinch = { dist: pointerDistance(), scale: tf.current.scale };
        vp.style.cursor = '';
        return;
      }
      drag = { id: e.pointerId, lx: e.clientX, ly: e.clientY };
      vp.style.cursor = 'grabbing';
    };
    const onPointerMove = (e: PointerEvent) => {
      if (active.has(e.pointerId)) active.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && active.size >= 2 && pinch.dist > 0) {
        const mid = pointerMidpoint();
        const desired = pinch.scale * (pointerDistance() / pinch.dist);
        zoomAt(mid.x, mid.y, desired / tf.current.scale);
        return;
      }
      if (!drag || e.pointerId !== drag.id) return;
      tf.current.x += e.clientX - drag.lx;
      tf.current.y += e.clientY - drag.ly;
      drag.lx = e.clientX; drag.ly = e.clientY;
      apply();
    };
    const onPointerUp = (e: PointerEvent) => {
      active.delete(e.pointerId);
      if (active.size < 2) pinch = null;
      if (!drag || e.pointerId !== drag.id) return;
      if (vp.hasPointerCapture(e.pointerId)) vp.releasePointerCapture(e.pointerId);
      drag = null;
      vp.style.cursor = '';
    };

    vp.addEventListener('wheel', onWheel, { passive: false });
    vp.addEventListener('gesturestart', onGestureStart as EventListener, { passive: false });
    vp.addEventListener('gesturechange', onGestureChange as EventListener, { passive: false });
    vp.addEventListener('gestureend', onGestureEnd as EventListener, { passive: false });
    vp.addEventListener('pointerdown', onPointerDown);
    vp.addEventListener('pointermove', onPointerMove);
    vp.addEventListener('pointerup', onPointerUp);
    vp.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('resize', fitToViewport);
      vp.removeEventListener('wheel', onWheel);
      vp.removeEventListener('gesturestart', onGestureStart as EventListener);
      vp.removeEventListener('gesturechange', onGestureChange as EventListener);
      vp.removeEventListener('gestureend', onGestureEnd as EventListener);
      vp.removeEventListener('pointerdown', onPointerDown);
      vp.removeEventListener('pointermove', onPointerMove);
      vp.removeEventListener('pointerup', onPointerUp);
      vp.removeEventListener('pointercancel', onPointerUp);
    };
  }, [apply, minScale, maxScale]);

  const gridSvg = `url("data:image/svg+xml,%3Csvg width='120' height='120' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M120 0H0v120' fill='none' stroke='${encodeURIComponent(DC.grid)}' stroke-width='1'/%3E%3C/svg%3E")`;
  return (
    <div
      ref={vpRef}
      className="design-canvas"
      style={{
        height: '100vh', width: '100vw',
        background: DC.bg,
        overflow: 'hidden',
        overscrollBehavior: 'none',
        touchAction: 'none',
        position: 'relative',
        fontFamily: DC.font,
        boxSizing: 'border-box',
        userSelect: 'none',
        ...style,
      }}
    >
      <div className="deck-controls">
        <Link to="/" className="deck-control">Volver</Link>
        <button type="button" className="deck-control" aria-label="Alejar" onClick={() => zoomBy.current(0.8)}>−</button>
        <button type="button" className="deck-control" aria-label="Acercar" onClick={() => zoomBy.current(1.25)}>+</button>
      </div>
      <div
        ref={worldRef}
        style={{
          position: 'absolute', top: 0, left: 0,
          transformOrigin: '0 0',
          willChange: 'transform',
          width: 'max-content', minWidth: '100%',
          minHeight: '100%',
          padding: '60px 0 80px',
          backgroundImage: gridSvg,
          backgroundSize: '120px 120px',
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function DCSection({
  title, subtitle, children, gap = 48,
}: { title: ReactNode; subtitle?: ReactNode; children: ReactNode; gap?: number }) {
  return (
    <div style={{ marginBottom: 80, position: 'relative' }}>
      <div style={{ padding: '0 60px 36px', maxWidth: 640 }}>
        <div style={{
          fontSize: 22, fontWeight: 600, color: DC.title,
          letterSpacing: -0.3, marginBottom: 4,
        }}>{title}</div>
        {subtitle && (
          <div style={{
            fontSize: 14, fontWeight: 400, color: DC.subtitle,
          }}>{subtitle}</div>
        )}
      </div>
      <div style={{
        display: 'flex', gap, padding: '0 60px',
        alignItems: 'flex-start', width: 'max-content',
      }}>
        {children}
      </div>
    </div>
  );
}

export function DCArtboard({
  label, children, width, height, style = {},
}: {
  label?: ReactNode;
  children: ReactNode;
  width?: number;
  height?: number;
  style?: CSSProperties;
}) {
  return (
    <div style={{ position: 'relative', flexShrink: 0 }}>
      {label && (
        <div style={{
          position: 'absolute', bottom: '100%', left: 0,
          paddingBottom: 8,
          fontSize: 12, fontWeight: 500, color: DC.label,
          whiteSpace: 'nowrap',
        }}>{label}</div>
      )}
      <div style={{
        borderRadius: 2,
        boxShadow: '0 1px 3px rgba(0,0,0,0.08), 0 4px 16px rgba(0,0,0,0.06)',
        overflow: 'hidden',
        width, height,
        background: '#fff',
        ...style,
      }}>
        {children}
      </div>
    </div>
  );
}

export function DCPostIt({
  children, top, left, right, bottom, rotate = -2, width = 180,
}: {
  children: ReactNode;
  top?: number;
  left?: number;
  right?: number;
  bottom?: number;
  rotate?: number;
  width?: number;
}) {
  return (
    <div style={{
      position: 'absolute', top, left, right, bottom, width,
      background: DC.postitBg, padding: '14px 16px',
      fontFamily: '"Comic Sans MS", "Marker Felt", "Segoe Print", cursive',
      fontSize: 14, lineHeight: 1.4, color: DC.postitText,
      boxShadow: '0 2px 8px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.08)',
      transform: `rotate(${rotate}deg)`,
      zIndex: 5,
    }}>{children}</div>
  );
}
