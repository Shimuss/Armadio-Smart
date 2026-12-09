import { useMemo, useState } from 'react';
import { colorHexOf } from './imaging';
import { ItemSheet } from './ItemSheet';
import { useStore } from './store';
import { SEASONS, type Item } from './types';
import { Chips, haptic, Icon } from './ui';

const ALL = 'Tutti';
type View = 'rail' | 'grid';

const readView = (): View => {
  try { return (localStorage.getItem('armadio-view') as View) || 'rail'; } catch { return 'rail'; }
};

/** Tinta chiarissima del colore del capo, come sfondo della sua scheda. */
export function tint(hex: string, k = 0.86) {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return '#f4f5f2';
  const ch = (v: number) => Math.round(v + (255 - v) * k);
  return `rgb(${ch((n >> 16) & 255)} ${ch((n >> 8) & 255)} ${ch(n & 255)})`;
}
const itemHex = (i: Item) => (i.color ? colorHexOf(i.color) : i.colorHex);
const onShelf = (cat: string) => /scarp|stival|sandal|sneak|bors|zain|accessor|cappell|sciarp|cintur/i.test(cat);

function Hanger() {
  return (
    <svg className="hanger" viewBox="0 0 64 34" aria-hidden="true">
      <path d="M32 11a4.5 4.5 0 1 1 4.5-4.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M32 11v3L58 28.5a2 2 0 0 1-1 3.5H7a2 2 0 0 1-1-3.5L32 14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
    </svg>
  );
}

export function Wardrobe() {
  const { items, itemUrls, settings } = useStore();
  const [cat, setCat] = useState(ALL);
  const [season, setSeason] = useState('Ogni stagione');
  const [color, setColor] = useState('');
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [view, setView] = useState<View>(readView);
  const [editing, setEditing] = useState<Item | 'new' | null>(null);
  const [swing, setSwing] = useState('');

  const changeView = (v: View) => {
    setView(v);
    try { localStorage.setItem('armadio-view', v); } catch { /* niente */ }
  };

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
  const groups = settings.categories
    .map((c) => ({ cat: c, list: shown.filter((i) => i.category === c) }))
    .filter((g) => g.list.length);
  // categorie aggiunte e poi rimosse dalle impostazioni
  const orphans = shown.filter((i) => !settings.categories.includes(i.category));
  if (orphans.length) groups.push({ cat: 'Altro', list: orphans });

  const open = (i: Item) => {
    setSwing(i.id);
    haptic(6);
    setTimeout(() => { setSwing(''); setEditing(i); }, 260);
  };

  return (
    <section className="page wardrobe">
      <header className="page-head row">
        <div className="grow">
          <h1>Armadio</h1>
          <p className="sub">{items.length === 0 ? 'Ancora vuoto' : items.length === 1 ? '1 capo appeso' : `${items.length} capi appesi`}</p>
        </div>
        {items.length > 0 && (
          <>
            <button className={searching ? 'icon-btn soft on' : 'icon-btn soft'} aria-label="Cerca" aria-pressed={searching}
              onClick={() => { setSearching((v) => !v); if (searching) setQ(''); }}><Icon name="search" size={20} /></button>
            <div className="view-toggle" role="radiogroup" aria-label="Vista">
              <button role="radio" aria-checked={view === 'rail'} aria-label="Grucce" className={view === 'rail' ? 'on' : ''} onClick={() => changeView('rail')}><Icon name="rail" size={20} /></button>
              <button role="radio" aria-checked={view === 'grid'} aria-label="Griglia" className={view === 'grid' ? 'on' : ''} onClick={() => changeView('grid')}><Icon name="grid" size={18} /></button>
            </div>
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
          <div className="empty-rail" aria-hidden="true">
            <span className="rod" />
            <Hanger /><Hanger /><Hanger />
          </div>
          <h2>Le grucce ti aspettano</h2>
          <p>Fotografa un capo su uno sfondo chiaro e uniforme. Tolgo io lo sfondo e lo appendo nella categoria giusta.</p>
          <button className="btn primary big" onClick={() => setEditing('new')}><Icon name="camera" size={20} /> Aggiungi il primo capo</button>
        </div>
      ) : shown.length === 0 ? (
        <div className="empty small">
          <p>Nessun capo con questi filtri.</p>
          <button className="btn ghost" onClick={() => { setCat(ALL); setSeason('Ogni stagione'); setColor(''); setQ(''); }}>Togli i filtri</button>
        </div>
      ) : view === 'rail' ? (
        <div className="rails">
          {groups.map((g) => (
            <section key={g.cat} className="rail-group">
              <h2 className="rail-title">{g.cat}<span>{g.list.length}</span></h2>
              <div className={onShelf(g.cat) ? 'rail shelf' : 'rail'}>
                <span className="rod" aria-hidden="true" />
                <ul>
                  {g.list.map((i) => (
                    <li key={i.id}>
                      <button className={swing === i.id ? 'hung swing' : 'hung'} onClick={() => open(i)} aria-label={`${i.name}, ${i.category}`}>
                        {!onShelf(g.cat) && <Hanger />}
                        <span className="hung-img"><img src={itemUrls.get(i.id)} alt="" loading="lazy" /></span>
                        <span className="hung-name">{i.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ))}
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
