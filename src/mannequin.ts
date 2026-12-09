import { STAGE_H, STAGE_W, type Item, type Measurements } from './types';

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

type P = [number, number];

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

export function mannequinSvg(m: Measurements, fill = '#c9d0cc', stroke = '#9aa5a0') {
  const g = bodyGeometry(m);
  const { cx } = g;
  const neckHalf = g.headR * 0.42;
  const neckTop = g.top + g.headR * 1.85;
  const kneeY = g.crotchY + (g.feetY - g.crotchY) * 0.5;
  const ankleY = g.feetY - g.fig * 0.025;
  const side = (s: 1 | -1): P[] => [
    [cx + s * neckHalf, neckTop],
    [cx + s * neckHalf * 1.2, g.shoulderY - 4],
    [cx + s * g.shHalf, g.shoulderY + 8],
    [cx + s * Math.max(g.bustHalf, g.shHalf * 0.82), g.bustY],
    [cx + s * g.waistHalf, g.waistY],
    [cx + s * g.hipHalf, g.hipY],
    [cx + s * g.hipHalf * 0.6, kneeY],
    [cx + s * g.hipHalf * 0.42, ankleY],
    [cx + s * g.hipHalf * 0.13, ankleY],
    [cx + s * g.hipHalf * 0.14, kneeY],
  ];
  const right = side(1);
  const left = side(-1).reverse();
  const body = smoothClosed([...right, [cx, g.crotchY], ...left], 0.55);

  const armW = g.shHalf * 0.27;
  const arm = (s: 1 | -1) => {
    const outerX = (f: number) => cx + s * f;
    const elbowOut = Math.max(g.bustHalf, g.waistHalf + armW * 0.4, g.shHalf * 0.9) + armW;
    const wristOut = g.hipHalf + armW * 0.75;
    const pts: P[] = [
      [outerX(g.shHalf - armW * 0.2), g.shoulderY + 4],
      [outerX(g.shHalf + armW * 0.45), g.shoulderY + armW * 1.2],
      [outerX(elbowOut), g.waistY],
      [outerX(wristOut), g.hipY + g.fig * 0.04],
      [outerX(wristOut - armW * 0.7), g.hipY + g.fig * 0.045],
      [outerX(elbowOut - armW * 0.85), g.waistY],
      [outerX(Math.max(g.bustHalf, g.shHalf * 0.82) - armW * 0.1), g.bustY - g.fig * 0.02],
    ];
    const hand: P = [outerX(wristOut - armW * 0.35), g.hipY + g.fig * 0.07];
    return { d: smoothClosed(pts, 0.45), hand };
  };
  const aR = arm(1), aL = arm(-1);
  const footRx = g.hipHalf * 0.22, footRy = g.fig * 0.014;
  const footX = g.hipHalf * 0.3;
  const stroke2 = `stroke="${stroke}" stroke-width="1.5"`;
  const floorY = g.feetY - footRy * 0.4;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${STAGE_W} ${STAGE_H}" width="${STAGE_W}" height="${STAGE_H}">
<defs>
<linearGradient id="vol" x1="0" x2="1" y1="0" y2="0">
<stop offset="0" stop-color="#9ea8a3"/><stop offset=".22" stop-color="${fill}"/><stop offset=".42" stop-color="#e3e8e5"/>
<stop offset=".6" stop-color="${fill}"/><stop offset="1" stop-color="#939d98"/></linearGradient>
<linearGradient id="arm" x1="0" x2="1" y1="0" y2="0">
<stop offset="0" stop-color="#a3ada8"/><stop offset=".45" stop-color="#dde3df"/><stop offset="1" stop-color="#9aa49f"/></linearGradient>
<radialGradient id="head" cx=".4" cy=".35" r=".75">
<stop offset="0" stop-color="#e6ebe8"/><stop offset=".6" stop-color="${fill}"/><stop offset="1" stop-color="#97a19c"/></radialGradient>
<linearGradient id="top" x1="0" x2="0" y1="0" y2="1">
<stop offset="0" stop-color="#fff" stop-opacity=".0"/><stop offset=".5" stop-color="#fff" stop-opacity=".0"/><stop offset="1" stop-color="#1f2b3a" stop-opacity=".10"/></linearGradient>
<radialGradient id="floor"><stop offset="0" stop-color="#1f2b3a" stop-opacity=".28"/><stop offset="1" stop-color="#1f2b3a" stop-opacity="0"/></radialGradient>
</defs>
<ellipse cx="${cx}" cy="${floorY}" rx="${g.hipHalf * 1.6}" ry="${g.fig * 0.022}" fill="url(#floor)"/>
<path d="${aR.d}" fill="url(#arm)" ${stroke2}/><path d="${aL.d}" fill="url(#arm)" ${stroke2}/>
<circle cx="${aR.hand[0]}" cy="${aR.hand[1]}" r="${armW * 0.55}" fill="url(#head)" ${stroke2}/>
<circle cx="${aL.hand[0]}" cy="${aL.hand[1]}" r="${armW * 0.55}" fill="url(#head)" ${stroke2}/>
<ellipse cx="${cx + footX}" cy="${g.feetY - footRy}" rx="${footRx}" ry="${footRy}" fill="url(#arm)" ${stroke2}/>
<ellipse cx="${cx - footX}" cy="${g.feetY - footRy}" rx="${footRx}" ry="${footRy}" fill="url(#arm)" ${stroke2}/>
<path d="${body}" fill="url(#vol)" ${stroke2}/>
<path d="${body}" fill="url(#top)"/>
<path d="M${cx} ${g.crotchY + 4} L${cx} ${g.crotchY - g.fig * 0.035}" stroke="#8e9893" stroke-width="1.5" stroke-linecap="round" opacity=".6"/>
<ellipse cx="${cx}" cy="${g.top + g.headR}" rx="${g.headR * 0.8}" ry="${g.headR}" fill="url(#head)" ${stroke2}/>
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
