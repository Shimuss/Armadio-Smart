import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cloneCanvas } from './imaging';
import { haptic, Icon } from './ui';

type View = { z: number; tx: number; ty: number };
const MIN_Z = 1, MAX_Z = 8;
const LOUPE = 128; // diametro della lente, px
const LOUPE_ZOOM = 2.2; // ingrandimento della lente rispetto allo schermo

/**
 * Ritocco dello scontorno.
 * - un dito disegna: "Cancella" toglie, "Ripristina" riporta la foto originale
 * - due dita: ingrandisci e sposta (anche con i pulsanti o la rotellina)
 * - la lente sopra il dito mostra cosa stai toccando
 * - il pennello ha sempre la stessa misura sullo schermo: più ingrandisci, più è preciso
 */
export function MaskEditor({ original, result, onDone, onCancel }: {
  original: HTMLCanvasElement;
  result: HTMLCanvasElement;
  onDone: (c: HTMLCanvasElement) => void;
  onCancel: () => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loupeRef = useRef<HTMLCanvasElement>(null);
  const work = useRef(cloneCanvas(result));
  const undoStack = useRef<ImageData[]>([]);
  const redoStack = useRef<ImageData[]>([]);
  const [mode, setMode] = useState<'erase' | 'restore'>('erase');
  const [size, setSize] = useState(26); // diametro del pennello sullo schermo, px
  const [ghost, setGhost] = useState(true);
  const [view, setView] = useState<View>({ z: 1, tx: 0, ty: 0 });
  const [base, setBase] = useState({ b: 1, w: 0, h: 0, vw: 0, vh: 0 });
  const [cursor, setCursor] = useState<{ x: number; y: number; touch: boolean } | null>(null);
  const [, force] = useState(0);
  const viewRef = useRef(view); viewRef.current = view;

  // gesti in corso
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const stroke = useRef<{ last: [number, number] | null; active: boolean }>({ last: null, active: false });
  const pinch = useRef<{ d: number; cx: number; cy: number; v: View } | null>(null);

  /* ---------- disegno ---------- */
  const paint = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (ghost) {
      // le parti tolte restano visibili in trasparenza, per vedere il bordo
      ctx.globalAlpha = 0.28;
      ctx.drawImage(original, 0, 0);
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(work.current, 0, 0);
  };

  useEffect(() => {
    const c = canvasRef.current!;
    c.width = result.width;
    c.height = result.height;
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(paint, [ghost]);

  // misura dell'area: l'immagine ci sta tutta a zoom 1
  useLayoutEffect(() => {
    const el = viewportRef.current!;
    const measure = () => {
      const vw = el.clientWidth, vh = el.clientHeight;
      const b = Math.min(vw / result.width, vh / result.height);
      const w = result.width * b, h = result.height * b;
      setBase({ b, w, h, vw, vh });
      setView({ z: 1, tx: (vw - w) / 2, ty: (vh - h) / 2 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [result]);

  /** Tiene l'immagine dentro l'area visibile. */
  const clampView = (v: View): View => {
    const z = Math.min(MAX_Z, Math.max(MIN_Z, v.z));
    const w = base.w * z, h = base.h * z;
    const tx = w <= base.vw ? (base.vw - w) / 2 : Math.min(0, Math.max(base.vw - w, v.tx));
    const ty = h <= base.vh ? (base.vh - h) / 2 : Math.min(0, Math.max(base.vh - h, v.ty));
    return { z, tx, ty };
  };

  /** Ingrandisce mantenendo fermo il punto (px, py) dell'area. */
  const zoomAt = (factor: number, px: number, py: number, from: View = viewRef.current) => {
    const z = Math.min(MAX_Z, Math.max(MIN_Z, from.z * factor));
    const k = z / from.z;
    setView(clampView({ z, tx: px - (px - from.tx) * k, ty: py - (py - from.ty) * k }));
  };

  const local = (e: { clientX: number; clientY: number }) => {
    const r = viewportRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const toImage = (p: { x: number; y: number }): [number, number] => {
    const v = viewRef.current;
    return [(p.x - v.tx) / (v.z * base.b), (p.y - v.ty) / (v.z * base.b)];
  };

  const dab = (x: number, y: number) => {
    const radius = size / 2 / (viewRef.current.z * base.b);
    const ctx = work.current.getContext('2d')!;
    ctx.save();
    ctx.beginPath();
    const [lx, ly] = stroke.current.last ?? [x, y];
    const steps = Math.max(1, Math.ceil(Math.hypot(x - lx, y - ly) / Math.max(0.5, radius / 3)));
    for (let i = 1; i <= steps; i++) {
      const px = lx + ((x - lx) * i) / steps, py = ly + ((y - ly) * i) / steps;
      ctx.moveTo(px + radius, py);
      ctx.arc(px, py, radius, 0, Math.PI * 2);
    }
    if (mode === 'erase') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fill();
    } else {
      ctx.clip();
      ctx.drawImage(original, 0, 0);
    }
    ctx.restore();
    stroke.current.last = [x, y];
    paint();
  };

  const drawLoupe = (p: { x: number; y: number }) => {
    const l = loupeRef.current;
    if (!l) return;
    const dpr = window.devicePixelRatio || 1;
    if (l.width !== LOUPE * dpr) { l.width = LOUPE * dpr; l.height = LOUPE * dpr; }
    const ctx = l.getContext('2d')!;
    const [ix, iy] = toImage(p);
    const scale = viewRef.current.z * base.b * LOUPE_ZOOM * dpr; // px lente per px immagine
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, l.width, l.height);
    // scacchiera per vedere la trasparenza
    const sq = 8 * dpr;
    for (let y = 0; y < l.height; y += sq) for (let x = 0; x < l.width; x += sq) {
      ctx.fillStyle = ((x + y) / sq) % 2 ? '#eceeea' : '#ffffff';
      ctx.fillRect(x, y, sq, sq);
    }
    ctx.imageSmoothingEnabled = scale < 3;
    ctx.setTransform(scale, 0, 0, scale, l.width / 2 - ix * scale, l.height / 2 - iy * scale);
    if (ghost) { ctx.globalAlpha = 0.28; ctx.drawImage(original, 0, 0); ctx.globalAlpha = 1; }
    ctx.drawImage(work.current, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // cerchio del pennello e mirino
    const r = (size / 2) * LOUPE_ZOOM * dpr;
    ctx.lineWidth = 1.5 * dpr;
    ctx.strokeStyle = mode === 'erase' ? '#a3413a' : '#1f2b3a';
    ctx.beginPath(); ctx.arc(l.width / 2, l.height / 2, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(l.width / 2 - 5 * dpr, l.height / 2); ctx.lineTo(l.width / 2 + 5 * dpr, l.height / 2);
    ctx.moveTo(l.width / 2, l.height / 2 - 5 * dpr); ctx.lineTo(l.width / 2, l.height / 2 + 5 * dpr);
    ctx.stroke();
  };

  /* ---------- gesti ---------- */
  const startStroke = () => {
    const w = work.current;
    undoStack.current.push(w.getContext('2d')!.getImageData(0, 0, w.width, w.height));
    if (undoStack.current.length > 25) undoStack.current.shift();
    redoStack.current = [];
    stroke.current = { last: null, active: true };
  };
  const cancelStroke = () => {
    // il secondo dito è arrivato: il tratto appena iniziato non era voluto
    if (!stroke.current.active) return;
    const snap = undoStack.current.pop();
    if (snap) work.current.getContext('2d')!.putImageData(snap, 0, 0);
    stroke.current = { last: null, active: false };
    paint();
  };

  const pinchState = () => {
    const [a, b] = [...pointers.current.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  };

  const onDown = (e: React.PointerEvent) => {
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* puntatore già rilasciato */ }
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size === 2) {
      cancelStroke();
      setCursor(null);
      pinch.current = { ...pinchState(), v: viewRef.current };
      return;
    }
    if (pointers.current.size > 2) return;
    startStroke();
    dab(...toImage(p));
    setCursor({ ...p, touch: e.pointerType !== 'mouse' });
    if (e.pointerType !== 'mouse') drawLoupe(p);
    force((n) => n + 1);
  };

  const onMove = (e: React.PointerEvent) => {
    const p = local(e);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, p);
    if (pinch.current && pointers.current.size >= 2) {
      const s = pinchState(), st = pinch.current;
      const z = Math.min(MAX_Z, Math.max(MIN_Z, st.v.z * (s.d / st.d)));
      const k = z / st.v.z;
      setView(clampView({ z, tx: s.cx - (st.cx - st.v.tx) * k, ty: s.cy - (st.cy - st.v.ty) * k }));
      return;
    }
    if (stroke.current.active) {
      dab(...toImage(p));
      if (e.pointerType !== 'mouse') drawLoupe(p);
    }
    setCursor({ ...p, touch: e.pointerType !== 'mouse' });
  };

  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (stroke.current.active && pointers.current.size === 0) {
      stroke.current = { last: null, active: false };
      force((n) => n + 1);
    }
    if (e.pointerType !== 'mouse' || e.type === 'pointerleave') setCursor(null);
  };

  const onWheel = (e: React.WheelEvent) => {
    const p = local(e);
    zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y);
  };

  const swap = (from: React.MutableRefObject<ImageData[]>, to: React.MutableRefObject<ImageData[]>) => {
    const d = from.current.pop();
    if (!d) return;
    const w = work.current;
    to.current.push(w.getContext('2d')!.getImageData(0, 0, w.width, w.height));
    w.getContext('2d')!.putImageData(d, 0, 0);
    paint();
    haptic(6);
    force((n) => n + 1);
  };

  const center = () => ({ x: base.vw / 2, y: base.vh / 2 });
  const loupeLeft = cursor ? Math.min(base.vw - LOUPE - 6, Math.max(6, cursor.x - LOUPE / 2)) : 0;
  const loupeTop = cursor ? (cursor.y - LOUPE - 48 < 6 ? cursor.y + 48 : cursor.y - LOUPE - 48) : 0;

  return (
    <div className="mask-editor">
      <div
        ref={viewportRef}
        className="mask-viewport checker"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setCursor(null); }}
        onWheel={onWheel}
      >
        <canvas
          ref={canvasRef}
          style={{
            width: base.w, height: base.h,
            transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.z})`,
            imageRendering: view.z * base.b > 2.5 ? 'pixelated' : 'auto',
          }}
        />
        {cursor && (
          <span className={mode === 'erase' ? 'brush-ring erase' : 'brush-ring'}
            style={{ width: size, height: size, left: cursor.x - size / 2, top: cursor.y - size / 2 }} />
        )}
        {cursor?.touch && stroke.current.active && (
          <canvas ref={loupeRef} className="loupe" style={{ width: LOUPE, height: LOUPE, left: loupeLeft, top: loupeTop }} />
        )}
        <div className="zoom-ctl" onPointerDown={(e) => e.stopPropagation()}>
          <button aria-label="Riduci" onClick={() => zoomAt(1 / 1.5, center().x, center().y)} disabled={view.z <= MIN_Z}><Icon name="minus" size={18} /></button>
          <button className="zoom-val" aria-label="Vedi tutta l'immagine" onClick={() => setView(clampView({ z: 1, tx: 0, ty: 0 }))}>{Math.round(view.z * 100)}%</button>
          <button aria-label="Ingrandisci" onClick={() => zoomAt(1.5, center().x, center().y)} disabled={view.z >= MAX_Z}><Icon name="plus" size={18} /></button>
        </div>
      </div>
      <p className="hint mask-hint">Un dito per {mode === 'erase' ? 'cancellare' : 'ripristinare'}, due dita per ingrandire e spostarti.</p>

      <div className="seg" role="radiogroup" aria-label="Pennello">
        <button role="radio" aria-checked={mode === 'erase'} className={mode === 'erase' ? 'on' : ''} onClick={() => setMode('erase')}>Cancella</button>
        <button role="radio" aria-checked={mode === 'restore'} className={mode === 'restore' ? 'on' : ''} onClick={() => setMode('restore')}>Ripristina</button>
      </div>
      <label className="range">
        <span>Pennello</span>
        <span className="brush-dot" style={{ width: Math.max(6, size * 0.6), height: Math.max(6, size * 0.6) }} aria-hidden="true" />
        <input type="range" min={6} max={70} value={size} onChange={(e) => setSize(+e.target.value)} />
      </label>
      <label className="toggle">
        <input type="checkbox" checked={ghost} onChange={(e) => setGhost(e.target.checked)} />
        <span>Mostra in trasparenza le parti tolte</span>
      </label>
      <div className="row">
        <button className="icon-btn soft" aria-label="Annulla tratto" onClick={() => swap(undoStack, redoStack)} disabled={!undoStack.current.length}><Icon name="undo" size={20} /></button>
        <button className="icon-btn soft" aria-label="Ripeti tratto" onClick={() => swap(redoStack, undoStack)} disabled={!redoStack.current.length}><Icon name="redo" size={20} /></button>
        <span className="grow" />
        <button className="btn ghost" onClick={onCancel}>Esci</button>
        <button className="btn primary" onClick={() => onDone(work.current)}>Applica</button>
      </div>
    </div>
  );
}
