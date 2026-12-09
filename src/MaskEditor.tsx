import { useEffect, useRef, useState } from 'react';
import { cloneCanvas } from './imaging';
import { Icon } from './ui';

/** Ritocco dello scontorno: "Cancella" toglie, "Ripristina" riporta la foto originale. */
export function MaskEditor({ original, result, onDone, onCancel }: {
  original: HTMLCanvasElement;
  result: HTMLCanvasElement;
  onDone: (c: HTMLCanvasElement) => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const work = useRef(cloneCanvas(result));
  const history = useRef<ImageData[]>([]);
  const [mode, setMode] = useState<'erase' | 'restore'>('erase');
  const [size, setSize] = useState(28);
  const [, force] = useState(0);
  const last = useRef<[number, number] | null>(null);

  const paint = () => {
    const c = ref.current!;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(work.current, 0, 0);
  };

  useEffect(() => {
    const c = ref.current!;
    c.width = result.width;
    c.height = result.height;
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toCanvas = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const s = ref.current!.width / r.width;
    return { x: (e.clientX - r.left) * s, y: (e.clientY - r.top) * s, s };
  };

  const dab = (x: number, y: number, radius: number) => {
    const ctx = work.current.getContext('2d')!;
    ctx.save();
    ctx.beginPath();
    const [lx, ly] = last.current ?? [x, y];
    // tratto continuo tra l'ultimo punto e questo
    const steps = Math.max(1, Math.ceil(Math.hypot(x - lx, y - ly) / (radius / 3)));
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
    last.current = [x, y];
    paint();
  };

  const down = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    const w = work.current;
    history.current.push(w.getContext('2d')!.getImageData(0, 0, w.width, w.height));
    if (history.current.length > 20) history.current.shift();
    last.current = null;
    const p = toCanvas(e);
    dab(p.x, p.y, (size / 2) * p.s);
    force((n) => n + 1);
  };
  const move = (e: React.PointerEvent) => {
    if (!last.current) return;
    const p = toCanvas(e);
    dab(p.x, p.y, (size / 2) * p.s);
  };
  const up = () => { last.current = null; };
  const undo = () => {
    const d = history.current.pop();
    if (!d) return;
    work.current.getContext('2d')!.putImageData(d, 0, 0);
    paint();
    force((n) => n + 1);
  };

  return (
    <div className="mask-editor">
      <div className="mask-stage checker">
        <canvas ref={ref} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      </div>
      <div className="seg" role="radiogroup" aria-label="Pennello">
        <button role="radio" aria-checked={mode === 'erase'} className={mode === 'erase' ? 'on' : ''} onClick={() => setMode('erase')}>Cancella</button>
        <button role="radio" aria-checked={mode === 'restore'} className={mode === 'restore' ? 'on' : ''} onClick={() => setMode('restore')}>Ripristina</button>
      </div>
      <label className="range">
        <span>Pennello</span>
        <input type="range" min={8} max={80} value={size} onChange={(e) => setSize(+e.target.value)} />
      </label>
      <div className="row">
        <button className="btn ghost" onClick={undo} disabled={!history.current.length}><Icon name="undo" size={18} /> Annulla tratto</button>
        <span className="grow" />
        <button className="btn ghost" onClick={onCancel}>Esci</button>
        <button className="btn primary" onClick={() => onDone(work.current)}>Applica</button>
      </div>
    </div>
  );
}
