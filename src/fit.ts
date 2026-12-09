/**
 * Adattamento automatico di un capo al manichino.
 * 1. Legge la sagoma del capo (bordi sinistro e destro riga per riga).
 * 2. Prende le articolazioni del manichino nella posa attuale.
 * 3. Calcola i 12 punti di "Modella" in modo che busto, vita, fianchi e gambe
 *    del capo cadano sul corpo, e che le maniche ruotino con le braccia.
 */
import { skeleton, type P } from './mannequin';
import type { Item, Layer, Measurements, Pose } from './types';
import { COLS, ROWS } from './warp';

type Span = { l: number; r: number };
type Row = Span & { runs: Span[]; central: Span };
type Shape = { rows: (Row | null)[]; ratio: number };

const shapeCache = new WeakMap<HTMLImageElement, Shape>();

export function analyzeShape(img: HTMLImageElement): Shape {
  const hit = shapeCache.get(img);
  if (hit) return hit;
  const N = 96;
  const W = Math.min(200, img.naturalWidth);
  const H = Math.max(1, Math.round((W * img.naturalHeight) / img.naturalWidth));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, W, H);
  const { data } = ctx.getImageData(0, 0, W, H);
  const rows: (Row | null)[] = [];
  const gapMin = Math.max(2, Math.round(W * 0.015));
  for (let i = 0; i < N; i++) {
    const y = Math.min(H - 1, Math.round((i / (N - 1)) * (H - 1)));
    // tratti pieni della riga (busto, maniche, gambe), unendo i buchi piccoli
    const runs: Span[] = [];
    let start = -1, lastOn = -100;
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] > 60) {
        if (start < 0) start = x;
        else if (x - lastOn > gapMin) { runs.push({ l: start / (W - 1), r: lastOn / (W - 1) }); start = x; }
        lastOn = x;
      }
    }
    if (start >= 0) runs.push({ l: start / (W - 1), r: lastOn / (W - 1) });
    if (!runs.length) { rows.push(null); continue; }
    // tratto centrale: quello che passa per il centro; se al centro c'è il buco del colletto
    // o lo spazio tra le gambe vicino all'alto, unisce i due tratti ai lati
    let central = runs.find((q) => q.l <= 0.5 && q.r >= 0.5);
    if (!central) {
      const left = [...runs].reverse().find((q) => q.r < 0.5), right = runs.find((q) => q.l > 0.5);
      if (left && right && right.l - left.r < 0.3 && i < N * 0.3) central = { l: left.l, r: right.r };
      else {
        const dist = (q: Span) => Math.min(Math.abs(q.l - 0.5), Math.abs(q.r - 0.5));
        central = runs.reduce((a, b) => (dist(b) < dist(a) ? b : a));
      }
    }
    rows.push({ l: runs[0].l, r: runs[runs.length - 1].r, runs, central });
  }
  const s = { rows, ratio: img.naturalWidth / img.naturalHeight };
  shapeCache.set(img, s);
  return s;
}

function rowAt(shape: Shape, t: number): Row {
  const n = shape.rows.length - 1;
  const i0 = Math.round(Math.min(1, Math.max(0, t)) * n);
  for (let d = 0; d <= n; d++) {
    const a = shape.rows[i0 - d], b = shape.rows[i0 + d];
    if (a) return a;
    if (b) return b;
  }
  return { l: 0, r: 1, runs: [{ l: 0, r: 1 }], central: { l: 0, r: 1 } };
}
const spanAt = rowAt;

/** Mappa lineare a tratti da punti del capo (src) a punti del corpo (dst), prolungata ai lati. */
function piecewise(src: number[], dst: number[], x: number) {
  const n = src.length;
  let i = 0;
  while (i < n - 2 && x > src[i + 1]) i++;
  const a = src[i], b = src[i + 1];
  return dst[i] + ((x - a) / Math.max(1e-3, b - a)) * (dst[i + 1] - dst[i]);
}

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? 0; };
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const clamp01 = (u: number) => Math.min(1, Math.max(0, u));

export type Kind = 'top' | 'jacket' | 'dress' | 'skirt' | 'pants' | 'shoes' | 'other';

export function kindOf(category: string): Kind {
  const c = category.toLowerCase();
  const has = (...k: string[]) => k.some((x) => c.includes(x));
  if (has('giacc', 'cappott', 'giubb', 'piumin', 'blazer')) return 'jacket';
  if (has('vestit', 'abit', 'tut')) return 'dress';
  if (has('gonn')) return 'skirt';
  if (has('pantal', 'jeans', 'short', 'legging')) return 'pants';
  if (has('scarp', 'stival', 'sandal', 'sneak')) return 'shoes';
  if (has('magli', 'top', 'camic', 'felp', 't-shirt', 'canott', 'maglion', 'cardig')) return 'top';
  return 'other';
}

/** Restituisce posizione, dimensioni e punti di Modella, oppure null se il capo non si adatta (borse, accessori). */
export function fitToMannequin(
  item: Pick<Item, 'category' | 'w' | 'h'>, img: HTMLImageElement, m: Measurements, pose: Pose,
): Pick<Layer, 'x' | 'y' | 'w' | 'h' | 'rotation' | 'flip' | 'mesh'> | null {
  const kind = kindOf(item.category);
  if (kind === 'other') return null;
  const sk = skeleton(m, pose);
  const { g } = sk;
  const shape = analyzeShape(img);
  const W = item.w, H = item.h;

  if (kind === 'shoes') {
    const xL = sk.L.A[0], xR = sk.R.A[0];
    const w = Math.abs(xR - xL) + sk.footRx * 2.6;
    const h = w / shape.ratio;
    const bottom = Math.max(sk.L.A[1], sk.R.A[1]) + sk.footRy * 2;
    return { x: (xL + xR) / 2, y: bottom - h / 2, w, h, rotation: 0, flip: false };
  }

  const ease = kind === 'jacket' ? 1.13 : kind === 'top' ? 1.07 : 1.05;
  const pad = kind === 'jacket' ? 7 : 4;
  // mezza larghezza del corpo a una certa altezza (busto e bacino)
  const body = (y: number) => {
    const stops: [number, number][] = [
      [g.shoulderY, g.shHalf],
      [g.bustY, Math.max(g.bustHalf, g.shHalf * 0.82)],
      [g.waistY, g.waistHalf],
      [g.hipY, g.hipHalf],
      [g.crotchY, g.hipHalf * 0.97],
    ];
    if (y <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      if (y <= stops[i][0]) return lerp(stops[i - 1][1], stops[i][1], (y - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
    }
    return stops[stops.length - 1][1];
  };
  const half = (y: number) => body(y) * ease + pad;

  // bordi sinistro e destro di una gamba del manichino a una certa altezza
  const legEdges = (y: number, side: typeof sk.L): [number, number] => {
    let c: number, w: number;
    if (y <= side.K[1]) {
      const u = clamp01((y - side.H[1]) / (side.K[1] - side.H[1]));
      c = lerp(side.H[0], side.K[0], u); w = lerp(g.hipHalf * 0.98, g.hipHalf * 0.52, u);
    } else {
      const u = clamp01((y - side.K[1]) / (side.A[1] - side.K[1]));
      c = lerp(side.K[0], side.A[0], u); w = lerp(g.hipHalf * 0.5, g.hipHalf * 0.3, u);
    }
    const hw = (w / 2) * 1.15 + 3;
    return [c - hw, c + hw];
  };

  const pts: P[] = [];
  const widthOf = (t: number) => { const s = spanAt(shape, t); return s.r - s.l; };

  if (kind === 'top' || kind === 'jacket' || kind === 'dress') {
    const n = shape.rows.length - 1;
    const cw = (r: Row | null) => (r ? r.central.r - r.central.l : 0);
    // larghezza del busto: tratto centrale nella parte bassa del capo
    const core = median(shape.rows.slice(Math.round(n * 0.45), Math.round(n * 0.9)).filter(Boolean).map(cw)) || 0.5;
    // fine delle maniche corte o ascella delle maniche lunghe
    let sleeveEnd = 0;
    for (let i = Math.round(n * 0.08); i < n * 0.75; i++) {
      if (cw(shape.rows[i]) && cw(shape.rows[i]) <= core * 1.12) { sleeveEnd = i / n; break; }
    }
    // fin dove arrivano le maniche (tratti fuori dal busto o riga più larga del busto)
    let sleeveBottom = sleeveEnd;
    shape.rows.forEach((r, i) => {
      if (r && (r.runs.length > 1 || r.r - r.l > cw(r) * 1.15) && i / n <= 0.97 && i / n > sleeveBottom) {
        if (r.runs.length > 1 && i / n < 0.95) sleeveBottom = i / n;
      }
    });
    const coreSpan = (t: number) => rowAt(shape, Math.max(t, sleeveEnd)).central;
    const coreWpx = (coreSpan(Math.max(sleeveEnd, 0.4)).r - coreSpan(Math.max(sleeveEnd, 0.4)).l) * W;
    const yTop = g.shoulderY - g.fig * 0.035;
    const armpitY = g.bustY - g.fig * 0.01;
    const k = (2 * half(armpitY)) / Math.max(1, coreWpx);
    let kv = sleeveEnd > 0.15 ? (armpitY - yTop) / (sleeveEnd * H) : k;
    kv = Math.min(k * 1.3, Math.max(k * 0.8, kv));
    const tall = H * kv;
    const tHip = clamp01((g.hipY - yTop) / tall);
    const coreW = (t: number) => { const c = coreSpan(t); return c.r - c.l; };
    for (let j = 0; j < ROWS; j++) {
      const t = j / (ROWS - 1);
      const y = yTop + t * tall;
      // sotto i fianchi il capo conserva la sua forma (gonna, svasatura)
      const hw = y > g.hipY ? half(g.hipY) * (coreW(t) / Math.max(0.05, coreW(tHip))) : half(y);
      const sp = coreSpan(t);
      for (let i = 0; i < COLS; i++) {
        pts.push([piecewise([sp.l, sp.r], [g.cx - hw, g.cx + hw], i / (COLS - 1)), y]);
      }
    }
    // le maniche seguono le braccia: ruotano le colonne esterne attorno alla spalla
    if (sleeveEnd > 0.06) {
      for (const [col, side] of [[0, sk.L], [COLS - 1, sk.R]] as const) {
        const rest = sk.dir(side.s, 8), now = sk.dir(side.s, side.a);
        const phi = Math.atan2(now[1], now[0]) - Math.atan2(rest[1], rest[0]);
        if (Math.abs(phi) < 0.05) continue;
        for (let j = 0; j < ROWS; j++) {
          const t = j / (ROWS - 1);
          if (t > sleeveBottom + 0.12) continue;
          const kk = j * COLS + col;
          const [px, py] = pts[kk];
          const dx = px - side.S[0], dy = py - side.S[1];
          const f = j === 0 ? 0.55 : 0.95;
          const c = Math.cos(phi * f), sn = Math.sin(phi * f);
          pts[kk] = [side.S[0] + dx * c - dy * sn, side.S[1] + dx * sn + dy * c];
        }
      }
    }
  } else {
    // gonne e pantaloni: la cintura va in vita
    const top = spanAt(shape, 0.02);
    const yTop = g.waistY - g.fig * 0.012;
    const k = (2 * half(g.waistY)) / Math.max(1, (top.r - top.l) * W);
    const long = H / W > 1.5;
    const ankle = Math.max(sk.L.A[1], sk.R.A[1]);
    const kv = kind === 'pants' && long ? (ankle + sk.footRy - yTop) / H : k;
    const tall = H * kv;
    const tHip = clamp01((g.hipY - yTop) / tall);
    for (let j = 0; j < ROWS; j++) {
      const t = j / (ROWS - 1);
      const y = yTop + t * tall;
      const row = rowAt(shape, t);
      let src: number[], dst: number[];
      if (kind === 'pants' && y > g.crotchY + 4 && row.runs.length >= 2) {
        // due gambe: ogni gamba del pantalone va sulla gamba del manichino
        const L = row.runs[0], R = row.runs[row.runs.length - 1];
        const [lo, li] = legEdges(y, sk.L), [ri, ro] = legEdges(y, sk.R);
        src = [L.l, L.r, R.l, R.r]; dst = [lo, li, ri, ro];
      } else if (kind === 'pants' && y > g.crotchY) {
        const [lo] = legEdges(y, sk.L), [, ro] = legEdges(y, sk.R);
        src = [row.l, row.r]; dst = [lo, ro];
      } else if (y > g.hipY) {
        const hw = half(g.hipY) * (widthOf(t) / Math.max(0.05, widthOf(tHip)));
        src = [row.l, row.r]; dst = [g.cx - hw, g.cx + hw];
      } else {
        src = [row.l, row.r]; dst = [g.cx - half(y), g.cx + half(y)];
      }
      for (let i = 0; i < COLS; i++) pts.push([piecewise(src, dst, i / (COLS - 1)), y]);
    }
  }

  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = Math.max(20, x1 - x0), h = Math.max(20, y1 - y0);
  const mesh = pts.flatMap(([x, y]) => [(x - x0) / w, (y - y0) / h]);
  return { x: x0 + w / 2, y: y0 + h / 2, w, h, rotation: 0, flip: false, mesh };
}
