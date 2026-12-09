import { useEffect, useMemo, useRef, useState } from 'react';
import { loadImage } from './imaging';

/** URL temporaneo per un Blob, liberato quando non serve più. */
export function useBlobUrl(blob?: Blob) {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : undefined), [blob]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}

/** Mappa id → URL per una lista di oggetti con un Blob. */
export function useBlobUrls<T extends { id: string }>(list: T[], pick: (t: T) => Blob) {
  const cache = useRef(new Map<string, { blob: Blob; url: string }>());
  const urls = useMemo(() => {
    const next = new Map<string, { blob: Blob; url: string }>();
    for (const t of list) {
      const blob = pick(t);
      const old = cache.current.get(t.id);
      next.set(t.id, old && old.blob === blob ? old : { blob, url: URL.createObjectURL(blob) });
    }
    for (const [id, e] of cache.current) if (next.get(id) !== e) URL.revokeObjectURL(e.url);
    cache.current = next;
    return new Map([...next].map(([id, e]) => [id, e.url]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list]);
  return urls;
}

export function useHtmlImage(src?: string) {
  const [img, setImg] = useState<HTMLImageElement>();
  useEffect(() => {
    let alive = true;
    if (!src) { setImg(undefined); return; }
    loadImage(src).then((i) => alive && setImg(i)).catch(() => alive && setImg(undefined));
    return () => { alive = false; };
  }, [src]);
  return img;
}
