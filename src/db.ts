import { openDB, type DBSchema } from 'idb';
import { DEFAULT_SETTINGS, type Item, type Outfit, type Settings } from './types';

interface ArmadioDB extends DBSchema {
  items: { key: string; value: Item };
  outfits: { key: string; value: Outfit };
  settings: { key: string; value: Settings };
}

const dbPromise = openDB<ArmadioDB>('armadio', 1, {
  upgrade(db) {
    db.createObjectStore('items', { keyPath: 'id' });
    db.createObjectStore('outfits', { keyPath: 'id' });
    db.createObjectStore('settings');
  },
});

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export async function getAll() {
  const db = await dbPromise;
  const [items, outfits, settings] = await Promise.all([
    db.getAll('items'),
    db.getAll('outfits'),
    db.get('settings', 'profile'),
  ]);
  return {
    items: items.sort((a, b) => b.createdAt - a.createdAt),
    outfits: outfits.sort((a, b) => b.updatedAt - a.updatedAt),
    settings: { ...DEFAULT_SETTINGS, ...settings },
  };
}

export async function putItem(item: Item) {
  (await dbPromise).put('items', item);
}
export async function deleteItem(id: string) {
  (await dbPromise).delete('items', id);
}
export async function putOutfit(o: Outfit) {
  (await dbPromise).put('outfits', o);
}
export async function deleteOutfit(id: string) {
  (await dbPromise).delete('outfits', id);
}
export async function putSettings(s: Settings) {
  (await dbPromise).put('settings', s, 'profile');
}

/* ---------- Backup ---------- */

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(b);
  });

const dataUrlToBlob = async (u: string) => (await fetch(u)).blob();

export async function exportBackup(): Promise<Blob> {
  const { items, outfits, settings } = await getAll();
  const data = {
    app: 'armadio',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: { ...settings, photo: settings.photo ? await blobToDataUrl(settings.photo) : undefined },
    items: await Promise.all(items.map(async (i) => ({ ...i, image: await blobToDataUrl(i.image) }))),
    outfits: await Promise.all(outfits.map(async (o) => ({ ...o, preview: await blobToDataUrl(o.preview) }))),
  };
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}

export async function importBackup(file: File) {
  const data = JSON.parse(await file.text());
  if (data.app !== 'armadio') throw new Error('Questo file non è un backup di Armadio.');
  const items: Item[] = await Promise.all(
    data.items.map(async (i: Item & { image: string }) => ({ ...i, image: await dataUrlToBlob(i.image) })),
  );
  const outfits: Outfit[] = await Promise.all(
    data.outfits.map(async (o: Outfit & { preview: string }) => ({ ...o, preview: await dataUrlToBlob(o.preview) })),
  );
  const s = data.settings;
  const settings: Settings = { ...DEFAULT_SETTINGS, ...s, photo: s.photo ? await dataUrlToBlob(s.photo) : undefined };
  const db = await dbPromise;
  const tx2 = db.transaction(['items', 'outfits', 'settings'], 'readwrite');
  tx2.objectStore('items').clear();
  tx2.objectStore('outfits').clear();
  for (const i of items) tx2.objectStore('items').put(i);
  for (const o of outfits) tx2.objectStore('outfits').put(o);
  tx2.objectStore('settings').put(settings, 'profile');
  await tx2.done;
}
