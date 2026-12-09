import { useMemo, useState } from 'react';
import { ItemSheet } from './ItemSheet';
import { useStore } from './store';
import { SEASONS, type Item } from './types';
import { Chips, Icon } from './ui';

const ALL = 'Tutti';

export function Wardrobe() {
  const { items, itemUrls, settings } = useStore();
  const [cat, setCat] = useState(ALL);
  const [season, setSeason] = useState('Ogni stagione');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Item | 'new' | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { [ALL]: items.length };
    for (const i of items) c[i.category] = (c[i.category] ?? 0) + 1;
    return c;
  }, [items]);

  const shown = items.filter((i) =>
    (cat === ALL || i.category === cat) &&
    (season === 'Ogni stagione' || i.seasons.includes(season)) &&
    (!q || `${i.name} ${i.brand} ${i.color} ${i.notes}`.toLowerCase().includes(q.toLowerCase())),
  );

  const cats = [ALL, ...settings.categories.filter((c) => counts[c])];

  return (
    <section className="page">
      <header className="page-head">
        <h1>Armadio</h1>
        <p className="sub">{items.length === 1 ? '1 capo' : `${items.length} capi`}</p>
      </header>

      {items.length > 0 && (
        <>
          <div className="search">
            <Icon name="search" size={18} />
            <input type="search" placeholder="Cerca per nome, marca, colore" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Chips options={cats} value={cat} onChange={setCat} counts={counts} />
          <Chips options={['Ogni stagione', ...SEASONS]} value={season} onChange={setSeason} />
        </>
      )}

      {items.length === 0 ? (
        <div className="empty">
          <div className="empty-art" aria-hidden="true"><Icon name="hanger" size={56} /></div>
          <h2>L'armadio è vuoto</h2>
          <p>Fotografa un capo su uno sfondo uniforme: lo scontorno lo faccio io e lo metto nella categoria giusta.</p>
          <button className="btn primary" onClick={() => setEditing('new')}><Icon name="plus" size={18} /> Aggiungi il primo capo</button>
        </div>
      ) : shown.length === 0 ? (
        <p className="muted pad">Nessun capo corrisponde ai filtri.</p>
      ) : (
        <ul className="grid">
          {shown.map((i) => (
            <li key={i.id}>
              <button className="tile" onClick={() => setEditing(i)} aria-label={`${i.name}, ${i.category}`}>
                <img src={itemUrls.get(i.id)} alt="" loading="lazy" />
                <span className="tile-name">{i.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {items.length > 0 && (
        <button className="fab" onClick={() => setEditing('new')} aria-label="Aggiungi capo">
          <Icon name="plus" size={26} />
        </button>
      )}

      {editing && (
        <ItemSheet
          item={editing === 'new' ? undefined : editing}
          defaultCategory={cat !== ALL ? cat : undefined}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}
