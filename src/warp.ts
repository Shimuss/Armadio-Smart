/**
 * Deformazione dei capi: una griglia di punti di controllo (COLS x ROWS) in coordinate
 * normalizzate del riquadro del capo. Il capo viene ridisegnato a triangoli seguendo
 * una superficie morbida che passa per i punti.
 */
export const COLS = 5;
export const ROWS = 4;
const NX = 10;
const NY = 14;

export const defaultMesh = (): number[] => {
  const m: number[] = [];
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) m.push(i / (COLS - 1), j / (ROWS - 1));
  return m;
};

/** Le griglie salvate con un altro numero di punti (versioni vecchie) vengono ignorate. */
export const validMesh = (m?: number[]) => (m && m.length === COLS * ROWS * 2 ? m : undefined);

export const isDefaultMesh = (m?: number[]) => {
  const v = validMesh(m);
  return !v || defaultMesh().every((x, k) => Math.abs(x - v[k]) < 1e-4);
};

const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
  0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);

/** Punto della superficie per (s, t) in [0, 1]. */
function evalMesh(m: number[], s: number, t: number): [number, number] {
  const at = (i: number, j: number, k: 0 | 1) => {
    // fuori dalla griglia: prolunga in linea retta
    const ci = Math.min(COLS - 1, Math.max(0, i)), cj = Math.min(ROWS - 1, Math.max(0, j));
    const P = (a: number, b: number) => m[(b * COLS + a) * 2 + k];
    let v = P(ci, cj);
    if (i !== ci) v += Math.abs(i - ci) * (P(ci, cj) - P(ci - Math.sign(i - ci), cj));
    if (j !== cj) v += Math.abs(j - cj) * (P(ci, cj) - P(ci, cj - Math.sign(j - cj)));
    return v;
  };
  const sc = s * (COLS - 1), tc = t * (ROWS - 1);
  const i = Math.min(COLS - 2, Math.floor(sc)), j = Math.min(ROWS - 2, Math.floor(tc));
  const fs = sc - i, ft = tc - j;
  const out: [number, number] = [0, 0];
  for (const k of [0, 1] as const) {
    const rows = [-1, 0, 1, 2].map((dj) =>
      cr(at(i - 1, j + dj, k), at(i, j + dj, k), at(i + 1, j + dj, k), at(i + 2, j + dj, k), fs));
    out[k] = cr(rows[0], rows[1], rows[2], rows[3], ft);
  }
  return out;
}

type Pt = [number, number];

/** Risolve la trasformazione affine che porta il triangolo s nel triangolo d. */
function affine(s: Pt[], d: Pt[]) {
  const det = (a: number[][]) =>
    a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) -
    a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) +
    a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
  const A = s.map(([x, y]) => [x, y, 1]);
  const D = det(A);
  if (Math.abs(D) < 1e-9) return null;
  const solve = (r: number[]) => [0, 1, 2].map((c) => det(A.map((row, i) => row.map((v, k) => (k === c ? r[i] : v)))) / D);
  const [a, c, e] = solve(d.map((p) => p[0]));
  const [b, dd, f] = solve(d.map((p) => p[1]));
  return [a, b, c, dd, e, f] as const;
}

export type Warped = { canvas: HTMLCanvasElement | HTMLImageElement; box: [number, number, number, number] };

export function renderWarp(img: HTMLImageElement | HTMLCanvasElement, mesh?: number[], maxDim = 720): Warped {
  if (!validMesh(mesh) || isDefaultMesh(mesh)) return { canvas: img, box: [0, 0, 1, 1] };
  mesh = mesh!;
  const W = img.width, H = img.height;
  const k = Math.min(1, maxDim / Math.max(W, H));
  const grid: Pt[][] = [];
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (let y = 0; y <= NY; y++) {
    const row: Pt[] = [];
    for (let x = 0; x <= NX; x++) {
      const p = evalMesh(mesh, x / NX, y / NY);
      u0 = Math.min(u0, p[0]); u1 = Math.max(u1, p[0]);
      v0 = Math.min(v0, p[1]); v1 = Math.max(v1, p[1]);
      row.push(p);
    }
    grid.push(row);
  }
  const outW = W * k, outH = H * k;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil((u1 - u0) * outW));
  c.height = Math.max(1, Math.ceil((v1 - v0) * outH));
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  const dst = (p: Pt): Pt => [(p[0] - u0) * outW, (p[1] - v0) * outH];
  const src = (x: number, y: number): Pt => [(x / NX) * W, (y / NY) * H];

  const tri = (s: Pt[], d: Pt[]) => {
    const m = affine(s, d);
    if (!m) return;
    // allarga appena il triangolo di destinazione per non lasciare fessure
    const cx = (d[0][0] + d[1][0] + d[2][0]) / 3, cy = (d[0][1] + d[1][1] + d[2][1]) / 3;
    ctx.save();
    ctx.beginPath();
    d.forEach(([x, y], i) => {
      const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy) || 1;
      const px = x + (dx / l) * 0.8, py = y + (dy / l) * 0.8;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    });
    ctx.closePath();
    ctx.clip();
    ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
    // disegna solo la porzione di immagine che serve al triangolo
    const xs = s.map((p) => p[0]), ys = s.map((p) => p[1]);
    const sx = Math.max(0, Math.floor(Math.min(...xs)) - 2), sy = Math.max(0, Math.floor(Math.min(...ys)) - 2);
    const sw = Math.min(W, Math.ceil(Math.max(...xs)) + 2) - sx, sh = Math.min(H, Math.ceil(Math.max(...ys)) + 2) - sy;
    if (sw > 0 && sh > 0) ctx.drawImage(img, sx, sy, sw, sh, sx, sy, sw, sh);
    ctx.restore();
  };

  for (let y = 0; y < NY; y++) {
    for (let x = 0; x < NX; x++) {
      const a = src(x, y), b = src(x + 1, y), cc = src(x + 1, y + 1), d = src(x, y + 1);
      const A = dst(grid[y][x]), B = dst(grid[y][x + 1]), C = dst(grid[y + 1][x + 1]), D = dst(grid[y + 1][x]);
      tri([a, b, cc], [A, B, C]);
      tri([a, cc, d], [A, C, D]);
    }
  }
  return { canvas: c, box: [u0, v0, u1, v1] };
}
