export const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('Immagine non leggibile'));
    img.src = src;
  });

export async function blobToCanvas(blob: Blob, max = 1280): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * s);
    c.height = Math.round(img.naturalHeight * s);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const canvasToBlob = (c: HTMLCanvasElement, type = 'image/png', q?: number) =>
  new Promise<Blob>((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error('Esportazione non riuscita'))), type, q),
  );

export function cloneCanvas(c: HTMLCanvasElement) {
  const n = document.createElement('canvas');
  n.width = c.width;
  n.height = c.height;
  n.getContext('2d')!.drawImage(c, 0, 0);
  return n;
}

/** Scontorno nel browser: il modello si scarica la prima volta e poi resta in cache. */
export async function removeBg(
  c: HTMLCanvasElement,
  onProgress?: (fraction: number, phase: 'download' | 'compute') => void,
): Promise<HTMLCanvasElement> {
  const { removeBackground } = await import('@imgly/background-removal');
  const input = await canvasToBlob(c);
  const out = await removeBackground(input, {
    model: 'isnet_fp16',
    output: { format: 'image/png' },
    progress: (key, current, total) => {
      if (!onProgress || !total) return;
      onProgress(current / total, key.startsWith('fetch') ? 'download' : 'compute');
    },
  });
  const res = await blobToCanvas(out, Math.max(c.width, c.height));
  // riporta alla stessa risoluzione dell'originale (serve al ritocco)
  if (res.width !== c.width || res.height !== c.height) {
    const n = document.createElement('canvas');
    n.width = c.width;
    n.height = c.height;
    n.getContext('2d')!.drawImage(res, 0, 0, c.width, c.height);
    return n;
  }
  return res;
}

/** Ritaglia i bordi trasparenti. */
export function trimCanvas(c: HTMLCanvasElement, pad = 8): HTMLCanvasElement {
  const ctx = c.getContext('2d')!;
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 12) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return c;
  x0 = Math.max(0, x0 - pad);
  y0 = Math.max(0, y0 - pad);
  x1 = Math.min(width - 1, x1 + pad);
  y1 = Math.min(height - 1, y1 + pad);
  const n = document.createElement('canvas');
  n.width = x1 - x0 + 1;
  n.height = y1 - y0 + 1;
  n.getContext('2d')!.drawImage(c, x0, y0, n.width, n.height, 0, 0, n.width, n.height);
  return n;
}

const PALETTE: [string, string][] = [
  ['Nero', '#1c1c1e'],
  ['Bianco', '#f4f4f1'],
  ['Grigio', '#8e8e8e'],
  ['Grigio chiaro', '#c8c8c6'],
  ['Beige', '#d6c2a3'],
  ['Cammello', '#b58a5a'],
  ['Marrone', '#6e4a32'],
  ['Rosso', '#c0392b'],
  ['Bordeaux', '#6b1f2d'],
  ['Rosa', '#e7a3b6'],
  ['Arancione', '#e07b2a'],
  ['Giallo', '#efc53c'],
  ['Verde', '#3e7a4c'],
  ['Verde oliva', '#6e6f3a'],
  ['Azzurro', '#86b6d8'],
  ['Blu', '#27426e'],
  ['Blu notte', '#1b2638'],
  ['Denim', '#4d6a8e'],
  ['Viola', '#7a5a92'],
];

const hex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

export const COLOR_NAMES = PALETTE.map(([n]) => n);
export const colorHexOf = (name: string) => PALETTE.find(([n]) => n === name)?.[1] ?? '#999999';

/** Colore prevalente dei pixel non trasparenti, con il nome più vicino. */
export function dominantColor(c: HTMLCanvasElement): { name: string; hex: string } {
  const ctx = c.getContext('2d')!;
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  const step = Math.max(1, Math.floor(data.length / 4 / 40000)) * 4;
  for (let i = 0; i < data.length; i += step) {
    if (data[i + 3] < 200) continue;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const k = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const e = buckets.get(k) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += r; e.g += g; e.b += b;
    buckets.set(k, e);
  }
  let best: { n: number; r: number; g: number; b: number } | undefined;
  for (const e of buckets.values()) if (!best || e.n > best.n) best = e;
  if (!best) return { name: 'Grigio', hex: '#8e8e8e' };
  const r = best.r / best.n, g = best.g / best.n, b = best.b / best.n;
  let name = 'Grigio', d = Infinity;
  for (const [n, h] of PALETTE) {
    const pr = parseInt(h.slice(1, 3), 16), pg = parseInt(h.slice(3, 5), 16), pb = parseInt(h.slice(5, 7), 16);
    const dist = 2 * (r - pr) ** 2 + 4 * (g - pg) ** 2 + 3 * (b - pb) ** 2;
    if (dist < d) { d = dist; name = n; }
  }
  return { name, hex: hex(r, g, b) };
}

export async function readClipboardImage(): Promise<Blob> {
  if (!navigator.clipboard?.read) throw new Error('Il browser non permette di leggere gli appunti. Salva l\'immagine nelle Foto e scegli "Foto o fotocamera".');
  const entries = await navigator.clipboard.read();
  for (const e of entries) {
    const t = e.types.find((x) => x.startsWith('image/'));
    if (t) return e.getType(t);
  }
  throw new Error('Negli appunti non c\'è un\'immagine. Copia l\'immagine (non il link) e riprova.');
}

export async function fetchImage(url: string): Promise<Blob> {
  try {
    const r = await fetch(url, { mode: 'cors' });
    if (!r.ok) throw new Error();
    const b = await r.blob();
    if (!b.type.startsWith('image/')) throw new Error();
    return b;
  } catch {
    throw new Error('Questo sito non permette di scaricare l\'immagine. Tieni premuto sull\'immagine, salvala nelle Foto e importala da lì.');
  }
}
