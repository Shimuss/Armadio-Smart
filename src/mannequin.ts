import { STAGE_H, STAGE_W, type Item, type Measurements, type Pose } from './types';

/** Punti del corpo in unità della tela (600 x 800), calcolati dalle misure. */
export function bodyGeometry(m: Measurements) {
  const H = STAGE_H, cx = STAGE_W / 2;
  const top = H * 0.04;
  const fig = H * 0.92;
  const px = fig / m.height; // pixel per cm
  const headR = fig / 16;
  const shoulderY = top + fig * 0.175;
  const bustY = top + fig * 0.27;
  const waistY = top + fig * 0.385;
  const hipY = top + fig * 0.5;
  const feetY = top + fig;
  const crotchY = Math.min(feetY - fig * 0.35, Math.max(hipY + 8, feetY - m.inseam * px));
  const shHalf = (m.shoulders / 2) * px;
  const bustHalf = (m.bust / 6.4) * px;
  const waistHalf = (m.waist / 6.6) * px;
  const hipHalf = (m.hips / 6.2) * px;
  return { cx, top, fig, px, headR, shoulderY, bustY, waistY, hipY, crotchY, feetY, shHalf, bustHalf, waistHalf, hipHalf };
}

export type P = [number, number];

/** Curva chiusa morbida (Catmull-Rom) attraverso i punti. */
function smoothClosed(pts: P[], t = 0.5) {
  const n = pts.length;
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1: P = [p1[0] + ((p2[0] - p0[0]) * t) / 3, p1[1] + ((p2[1] - p0[1]) * t) / 3];
    const c2: P = [p2[0] - ((p3[0] - p1[0]) * t) / 3, p2[1] - ((p3[1] - p1[1]) * t) / 3];
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d + 'Z';
}

export const POSES: { name: string; pose: Pose }[] = [
  { name: 'Riposo', pose: { armL: 8, armR: 8, elbowL: 4, elbowR: 4, legs: 3 } },
  { name: 'Braccia aperte', pose: { armL: 38, armR: 38, elbowL: 0, elbowR: 0, legs: 6 } },
  { name: 'Mani sui fianchi', pose: { armL: 42, armR: 42, elbowL: 100, elbowR: 100, legs: 5 } },
  { name: 'Mano sul fianco', pose: { armL: 8, armR: 42, elbowL: 4, elbowR: 100, legs: 4 } },
  { name: 'Gambe aperte', pose: { armL: 14, armR: 14, elbowL: 6, elbowR: 6, legs: 12 } },
  { name: 'Braccia in fuori', pose: { armL: 56, armR: 56, elbowL: 0, elbowR: 0, legs: 4 } },
];
export const DEFAULT_POSE: Pose = POSES[0].pose;

const rad = (d: number) => (d * Math.PI) / 180;

/** Articolazioni del manichino nella posa data, in unità della tela. */
export function skeleton(m: Measurements, pose: Pose = DEFAULT_POSE) {
  const g = bodyGeometry(m);
  const dir = (s: number, deg: number): P => [s * Math.sin(rad(deg)), Math.cos(rad(deg))];
  const add = (a: P, d: P, k: number): P => [a[0] + d[0] * k, a[1] + d[1] * k];
  const footRy = g.fig * 0.014;
  const hipJointY = g.hipY + (g.crotchY - g.hipY) * 0.25;
  const legLen = g.feetY - footRy * 1.6 - hipJointY;
  const armW = g.shHalf * 0.27;
  const side = (s: 1 | -1) => {
    const a = s === 1 ? pose.armR : pose.armL;
    const e = s === 1 ? pose.elbowR : pose.elbowL;
    const H: P = [g.cx + s * g.hipHalf * 0.47, hipJointY];
    const K = add(H, dir(s, pose.legs), legLen * 0.5);
    const A = add(K, dir(s, pose.legs * 0.85), legLen * 0.5);
    const S: P = [g.cx + s * (g.shHalf - armW * 0.45), g.shoulderY + armW * 0.6];
    const E = add(S, dir(s, a), g.fig * 0.17);
    const fd = dir(s, a - e);
    const W = add(E, fd, g.fig * 0.145);
    return { s, a, e, H, K, A, S, E, W, fd };
  };
  return { g, armW, footRy, footRx: g.hipHalf * 0.24, legLen, hipJointY, R: side(1), L: side(-1), dir, add };
}

export function mannequinSvg(m: Measurements, pose: Pose = DEFAULT_POSE) {
  const g = bodyGeometry(m);
  const { cx } = g;
  const neckHalf = g.headR * 0.42;
  const neckTop = g.top + g.headR * 1.85;
  const defs: string[] = [];
  const parts: string[] = [];
  const stroke = 'stroke="#9aa5a0" stroke-width="1.5"';
  let gid = 0;

  /** Segmento di arto affusolato, con ombreggiatura che segue la sua direzione. */
  const limb = (a: P, b: P, w0: number, w1: number) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l;
    const id = `l${gid++}`;
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, wm = Math.max(w0, w1) / 2;
    defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${mx - nx * wm}" y1="${my - ny * wm}" x2="${mx + nx * wm}" y2="${my + ny * wm}">
<stop offset="0" stop-color="#9aa49f"/><stop offset=".45" stop-color="#e0e6e2"/><stop offset="1" stop-color="#97a19c"/></linearGradient>`);
    const p = (q: P, w: number, sgn: number) => `${(q[0] + nx * w / 2 * sgn).toFixed(1)} ${(q[1] + ny * w / 2 * sgn).toFixed(1)}`;
    parts.push(`<path d="M${p(a, w0, 1)} L${p(b, w1, 1)} A${w1 / 2} ${w1 / 2} 0 0 1 ${p(b, w1, -1)} L${p(a, w0, -1)} A${w0 / 2} ${w0 / 2} 0 0 1 ${p(a, w0, 1)}Z" fill="url(#${id})" ${stroke}/>`);
  };
  const joint = (c: P, r: number) => parts.push(`<circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="${r.toFixed(1)}" fill="url(#head)" ${stroke}/>`);
  const add = (a: P, d: P, k: number): P => [a[0] + d[0] * k, a[1] + d[1] * k];

  // ---- gambe
  const sk = skeleton(m, pose);
  const { footRx, footRy } = sk;
  const feet: P[] = [];
  const legs: (() => void)[] = [];
  for (const { s, H, K, A } of [sk.R, sk.L]) {
    feet.push(A);
    legs.push(() => {
      limb(H, K, g.hipHalf * 0.98, g.hipHalf * 0.52);
      limb(K, A, g.hipHalf * 0.5, g.hipHalf * 0.3);
      joint(K, g.hipHalf * 0.24);
      parts.push(`<ellipse cx="${A[0] + s * footRx * 0.25}" cy="${A[1] + footRy * 0.9}" rx="${footRx}" ry="${footRy}" fill="url(#head)" ${stroke}/>`);
    });
  }
  const floorX = (feet[0][0] + feet[1][0]) / 2, spread = Math.abs(feet[0][0] - feet[1][0]);
  parts.push(`<ellipse cx="${floorX}" cy="${g.feetY - footRy * 0.2}" rx="${spread / 2 + g.hipHalf * 0.9}" ry="${g.fig * 0.022}" fill="url(#floor)"/>`);
  legs.forEach((f) => f());

  // ---- busto
  const side = (s: 1 | -1): P[] => [
    [cx + s * neckHalf, neckTop],
    [cx + s * neckHalf * 1.2, g.shoulderY - 4],
    [cx + s * g.shHalf, g.shoulderY + 8],
    [cx + s * Math.max(g.bustHalf, g.shHalf * 0.82) * 0.98, g.bustY - g.fig * 0.02],
    [cx + s * g.bustHalf, g.bustY],
    [cx + s * g.waistHalf, g.waistY],
    [cx + s * g.hipHalf, g.hipY],
    [cx + s * g.hipHalf * 0.96, g.crotchY - g.fig * 0.01],
    [cx + s * g.hipHalf * 0.3, g.crotchY + g.fig * 0.006],
  ];
  const torso = smoothClosed([...side(1), [cx, g.crotchY + g.fig * 0.01], ...side(-1).reverse()], 0.5);
  parts.push(`<path d="${torso}" fill="url(#vol)" ${stroke}/><path d="${torso}" fill="url(#top)"/>`);
  parts.push(`<ellipse cx="${cx}" cy="${g.top + g.headR}" rx="${g.headR * 0.8}" ry="${g.headR}" fill="url(#head)" ${stroke}/>`);

  // ---- braccia (davanti al busto)
  const armW = g.shHalf * 0.27;
  for (const { S, E, W, fd } of [sk.R, sk.L]) {
    limb(S, E, armW, armW * 0.8);
    limb(E, W, armW * 0.78, armW * 0.6);
    joint(E, armW * 0.42);
    joint(S, armW * 0.5);
    joint(add(W, fd, armW * 0.55), armW * 0.55);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${STAGE_W} ${STAGE_H}" width="${STAGE_W}" height="${STAGE_H}">
<defs>
<linearGradient id="vol" x1="0" x2="1" y1="0" y2="0">
<stop offset="0" stop-color="#9ea8a3"/><stop offset=".22" stop-color="#c9d0cc"/><stop offset=".42" stop-color="#e3e8e5"/>
<stop offset=".6" stop-color="#c9d0cc"/><stop offset="1" stop-color="#939d98"/></linearGradient>
<radialGradient id="head" cx=".4" cy=".35" r=".75">
<stop offset="0" stop-color="#e6ebe8"/><stop offset=".6" stop-color="#c9d0cc"/><stop offset="1" stop-color="#97a19c"/></radialGradient>
<linearGradient id="top" x1="0" x2="0" y1="0" y2="1">
<stop offset=".5" stop-color="#1f2b3a" stop-opacity="0"/><stop offset="1" stop-color="#1f2b3a" stop-opacity=".10"/></linearGradient>
<radialGradient id="floor"><stop offset="0" stop-color="#1f2b3a" stop-opacity=".28"/><stop offset="1" stop-color="#1f2b3a" stop-opacity="0"/></radialGradient>
${defs.join('\n')}
</defs>
${parts.join('\n')}
</svg>`;
}

export const svgToDataUrl = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

/** Posizione iniziale di un capo sul corpo, in base alla categoria. */
export function defaultPlacement(item: Pick<Item, 'category' | 'w' | 'h'>, m: Measurements) {
  const g = bodyGeometry(m);
  const c = item.category.toLowerCase();
  const ratio = item.w / item.h;
  const has = (...k: string[]) => k.some((x) => c.includes(x));
  let width: number, topY: number | undefined, bottomY: number | undefined, x = g.cx, y: number | undefined;
  if (has('giacc', 'cappott', 'giubb')) { width = g.shHalf * 2 * 1.55; topY = g.shoulderY - g.fig * 0.03; }
  else if (has('magli', 'top', 'camic', 'felp', 't-shirt', 'canott')) { width = g.shHalf * 2 * 1.45; topY = g.shoulderY - g.fig * 0.025; }
  else if (has('vestit', 'abit', 'tut')) { width = g.shHalf * 2 * 1.35; topY = g.shoulderY - g.fig * 0.02; }
  else if (has('pantal', 'jeans', 'short')) { width = g.hipHalf * 2 * 1.2; topY = g.waistY - g.fig * 0.01; }
  else if (has('gonn')) { width = g.hipHalf * 2 * 1.35; topY = g.waistY - g.fig * 0.01; }
  else if (has('scarp', 'stival', 'sandal', 'sneak')) { width = g.hipHalf * 2 * 1.05; bottomY = g.feetY + 6; }
  else if (has('bors', 'zain')) { width = g.shHalf * 1.1; x = g.cx + g.hipHalf + g.shHalf * 0.45; y = g.hipY; }
  else if (has('cappell', 'berrett')) { width = g.headR * 2.4; topY = g.top - g.headR * 0.4; }
  else if (has('sciarp', 'collan', 'accessor')) { width = g.shHalf * 1.1; y = g.shoulderY + g.fig * 0.02; }
  else { width = g.shHalf * 2; y = (g.shoulderY + g.hipY) / 2; }
  let h = width / ratio;
  // capi lunghi: non oltre i piedi
  const maxH = g.feetY + 10 - (topY ?? g.top);
  if (h > maxH) { h = maxH; width = h * ratio; }
  if (y === undefined) y = topY !== undefined ? topY + h / 2 : (bottomY ?? g.feetY) - h / 2;
  return { x, y, w: width, h };
}
