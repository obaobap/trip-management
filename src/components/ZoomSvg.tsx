import { useRef, useState, type ReactNode } from 'react';

type VB = [number, number, number, number];

/** ドラッグで移動、ピンチ・ホイール・ボタンで拡大縮小できる SVG */
export function ZoomSvg({ base, children, maxZoom = 8 }: { base: VB; children: ReactNode; maxZoom?: number }) {
  const [vb, setVb] = useState<VB>(base);
  const ref = useRef<SVGSVGElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const pinch = useRef<{ dist: number; vb: VB } | null>(null);

  const clamp = (v: VB): VB => {
    const w = Math.min(base[2], Math.max(base[2] / maxZoom, v[2]));
    const h = (w / base[2]) * base[3];
    const x = Math.min(base[0] + base[2] - w, Math.max(base[0], v[0]));
    const y = Math.min(base[1] + base[3] - h, Math.max(base[1], v[1]));
    return [x, y, w, h];
  };

  const toSvg = (cx: number, cy: number, v: VB) => {
    const r = ref.current!.getBoundingClientRect();
    // preserveAspectRatio="xMidYMid meet" を考慮
    const s = Math.min(r.width / v[2], r.height / v[3]);
    const ox = (r.width - v[2] * s) / 2;
    const oy = (r.height - v[3] * s) / 2;
    return { x: v[0] + (cx - r.left - ox) / s, y: v[1] + (cy - r.top - oy) / s, s };
  };

  const zoomAt = (cx: number, cy: number, factor: number, from: VB = vb) => {
    const p = toSvg(cx, cy, from);
    const w = from[2] / factor;
    const h = from[3] / factor;
    setVb(clamp([p.x - ((p.x - from[0]) / from[2]) * w, p.y - ((p.y - from[1]) / from[3]) * h, w, h]));
  };

  const onDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) moved.current = 0;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), vb };
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, cur);
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      moved.current += 10;
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / pinch.current.dist, pinch.current.vb);
      return;
    }
    const dx = cur.x - prev.x;
    const dy = cur.y - prev.y;
    moved.current += Math.abs(dx) + Math.abs(dy);
    if (moved.current < 6) return;
    if (!ref.current?.hasPointerCapture(e.pointerId)) ref.current?.setPointerCapture(e.pointerId);
    const { s } = toSvg(cur.x, cur.y, vb);
    setVb((v) => clamp([v[0] - dx / s, v[1] - dy / s, v[2], v[3]]));
  };
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  };

  const zoomed = vb[2] < base[2] - 0.5;
  return (
    <div className="zoom-wrap">
      <svg
        ref={ref}
        viewBox={vb.join(' ')}
        preserveAspectRatio="xMidYMid meet"
        className="map-svg"
        style={{ aspectRatio: `${base[2]} / ${base[3]}` }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={(e) => zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.25 : 0.8)}
        onClickCapture={(e) => {
          if (moved.current >= 6) e.stopPropagation();
        }}
      >
        <g style={{ ['--k' as string]: base[2] / vb[2] }}>{children}</g>
      </svg>
      <div className="zoom-ctrl">
        <button onClick={() => { const r = ref.current!.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.6); }} aria-label="拡大">
          ＋
        </button>
        <button onClick={() => { const r = ref.current!.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1 / 1.6); }} aria-label="縮小">
          −
        </button>
        {zoomed && (
          <button onClick={() => setVb(base)} aria-label="全体表示">
            ⤢
          </button>
        )}
      </div>
    </div>
  );
}
