import { useMemo, useState } from 'react';
import { colorHexOf } from './imaging';
import { ItemSheet } from './ItemSheet';
import { useStore } from './store';
import { SEASONS, type Item } from './types';
import { Chips, haptic, Icon } from './ui';

const ALL = 'Tutti';

/** Tinta chiarissima del colore del capo, come sfondo della sua scheda. */
export function tint(hex: string, k = 0.86) {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return '#f4f5f2';
  const ch = (v: number) => Math.round(v + (255 - v) * k);
  return `rgb(${ch((n >> 16) & 255)} ${ch((n >> 8) & 255)} ${ch(n & 255)})`;
}
const itemHex = (i: Item) => (i.color ? colorHexOf(i.color) : i.colorHex);
export function Wardrobe() {
  const { items, itemUrls, settings } = useStore();
  const [cat, setCat] = useState(ALL);
  const [season, setSeason] = useState('Ogni stagione');
  const [color, setColor] = useState('');
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [editing, setEditing] = useState<Item | 'new' | null>(null);

  const counts = useMemo(() => {
    const c: Record<string, number> = { [ALL]: items.length };
    for (const i of items) c[i.category] = (c[i.category] ?? 0) + 1;
    return c;
  }, [items]);
  const colors = useMemo(() => [...new Set(items.map((i) => i.color).filter(Boolean))], [items]);

  const shown = items.filter((i) =>
    (cat === ALL || i.category === cat) &&
    (season === 'Ogni stagione' || i.seasons.includes(season)) &&
    (!color || i.color === color) &&
    (!q || `${i.name} ${i.brand} ${i.color} ${i.notes} ${i.category}`.toLowerCase().includes(q.toLowerCase())),
  );
  const cats = [ALL, ...settings.categories.filter((c) => counts[c])];
  const open = (i: Item) => { haptic(6); setEditing(i); };

  return (
    <section className="page wardrobe">
      <header className="page-head row">
        <div className="grow">
          <h1>Armadio</h1>
          <p className="sub">{items.length === 0 ? 'Ancora vuoto' : items.length === 1 ? '1 capo' : `${items.length} capi`}</p>
        </div>
        {items.length > 0 && (
          <>
            <button className={searching ? 'icon-btn soft on' : 'icon-btn soft'} aria-label="Cerca" aria-pressed={searching}
              onClick={() => { setSearching((v) => !v); if (searching) setQ(''); }}><Icon name="search" size={20} /></button>
          </>
        )}
      </header>

      {items.length > 0 && (
        <div className="filters">
          {searching && (
            <div className="search">
              <Icon name="search" size={18} />
              <input autoFocus type="search" placeholder="Nome, marca, colore…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          )}
          <Chips options={cats} value={cat} onChange={setCat} counts={counts} />
          <div className="chips">
            {['Ogni stagione', ...SEASONS].map((s) => (
              <button key={s} className={s === season ? 'chip small on' : 'chip small'} onClick={() => setSeason(s)}>{s}</button>
            ))}
          </div>
          {colors.length > 1 && (
            <div className="swatches" role="radiogroup" aria-label="Colore">
              <button role="radio" aria-checked={!color} className={!color ? 'swatch-btn all on' : 'swatch-btn all'} onClick={() => setColor('')}>Tutti</button>
              {colors.map((c) => (
                <button key={c} role="radio" aria-checked={color === c} aria-label={c} title={c}
                  className={color === c ? 'swatch-btn on' : 'swatch-btn'} style={{ background: colorHexOf(c) }}
                  onClick={() => setColor(color === c ? '' : c)} />
              ))}
            </div>
          )}
        </div>
      )}

      {items.length === 0 ? (
        <div className="empty">
          <div className="empty-art" aria-hidden="true"><Icon name="hanger" size={56} /></div>
          <h2>L'armadio è vuoto</h2>
          <p>Fotografa un capo su uno sfondo chiaro e uniforme. Tolgo io lo sfondo e lo metto nella categoria giusta.</p>
          <button className="btn primary big" onClick={() => setEditing('new')}><Icon name="camera" size={20} /> Aggiungi il primo capo</button>
        </div>
      ) : shown.length === 0 ? (
        <div className="empty small">
          <p>Nessun capo con questi filtri.</p>
          <button className="btn ghost" onClick={() => { setCat(ALL); setSeason('Ogni stagione'); setColor(''); setQ(''); }}>Togli i filtri</button>
        </div>
      ) : (
        <ul className="grid">
          {shown.map((i) => (
            <li key={i.id}>
              <button className="tile" onClick={() => open(i)} aria-label={`${i.name}, ${i.category}`} style={{ background: tint(itemHex(i)) }}>
                <img src={itemUrls.get(i.id)} alt="" loading="lazy" />
                <span className="tile-name">{i.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {items.length > 0 && (
        <button className="fab" onClick={() => { haptic(8); setEditing('new'); }} aria-label="Aggiungi capo">
          <Icon name="plus" size={28} />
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
