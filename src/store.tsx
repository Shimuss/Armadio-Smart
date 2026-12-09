import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import * as db from './db';
import { useBlobUrls } from './hooks';
import { DEFAULT_SETTINGS, type Item, type Outfit, type Settings } from './types';

type Store = {
  ready: boolean;
  items: Item[];
  outfits: Outfit[];
  settings: Settings;
  itemUrls: Map<string, string>;
  outfitUrls: Map<string, string>;
  saveItem: (i: Item) => Promise<void>;
  removeItem: (id: string) => Promise<void>;
  saveOutfit: (o: Outfit) => Promise<void>;
  removeOutfit: (id: string) => Promise<void>;
  saveSettings: (s: Settings) => Promise<void>;
  reload: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const itemUrls = useBlobUrls(items, (i) => i.image);
  const outfitUrls = useBlobUrls(outfits, (o) => o.preview);

  const reload = useCallback(async () => {
    const d = await db.getAll();
    setItems(d.items);
    setOutfits(d.outfits);
    setSettings(d.settings);
    setReady(true);
  }, []);

  useEffect(() => {
    void reload();
    // chiede al browser di non cancellare i dati quando lo spazio scarseggia
    void navigator.storage?.persist?.();
  }, [reload]);

  const store: Store = {
    ready, items, outfits, settings, itemUrls, outfitUrls, reload,
    saveItem: async (i) => {
      await db.putItem(i);
      setItems((l) => [i, ...l.filter((x) => x.id !== i.id)].sort((a, b) => b.createdAt - a.createdAt));
    },
    removeItem: async (id) => {
      await db.deleteItem(id);
      setItems((l) => l.filter((x) => x.id !== id));
    },
    saveOutfit: async (o) => {
      await db.putOutfit(o);
      setOutfits((l) => [o, ...l.filter((x) => x.id !== o.id)]);
    },
    removeOutfit: async (id) => {
      await db.deleteOutfit(id);
      setOutfits((l) => l.filter((x) => x.id !== id));
    },
    saveSettings: async (s) => {
      await db.putSettings(s);
      setSettings(s);
    },
  };
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider mancante');
  return s;
}
