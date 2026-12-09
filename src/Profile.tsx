import { useMemo, useRef, useState } from 'react';
import { exportBackup, importBackup } from './db';
import { useBlobUrl } from './hooks';
import { blobToCanvas, canvasToBlob, colorHexOf, removeBg } from './imaging';
import { mannequinSvg, svgToDataUrl } from './mannequin';
import { useStore } from './store';
import type { Measurements } from './types';
import { Chips, download, Icon, useFeedback } from './ui';

const ALL = 'Tutte';

const FIELDS: [keyof Measurements, string, number, number][] = [
  ['height', 'Altezza', 140, 205],
  ['shoulders', 'Larghezza spalle', 30, 56],
  ['bust', 'Seno / torace', 70, 140],
  ['waist', 'Vita', 50, 130],
  ['hips', 'Fianchi', 70, 150],
  ['inseam', 'Interno gamba', 60, 100],
];

export function Profile({ onOpenOutfit, onNewOutfit }: { onOpenOutfit: (id: string) => void; onNewOutfit?: () => void }) {
  const { outfits, outfitUrls, settings, saveSettings, reload, items } = useStore();
  const { confirm } = useFeedback();
  const [occ, setOcc] = useState(ALL);
  const [m, setM] = useState(settings.measurements);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [newOcc, setNewOcc] = useState('');
  const photoInput = useRef<HTMLInputElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  const photoUrl = useBlobUrl(settings.photo);
  const mannequinUrl = useMemo(() => svgToDataUrl(mannequinSvg(m, settings.pose)), [m, settings.pose]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { [ALL]: outfits.length };
    for (const o of outfits) c[o.occasion] = (c[o.occasion] ?? 0) + 1;
    return c;
  }, [outfits]);
  const topColor = useMemo(() => {
    const c: Record<string, number> = {};
    for (const i of items) if (i.color) c[i.color] = (c[i.color] ?? 0) + 1;
    return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  }, [items]);
  const occList = [ALL, ...settings.occasions.filter((o) => counts[o])];
  const shown = outfits.filter((o) => occ === ALL || o.occasion === occ);
  const saveTimer = useRef<number>(undefined);
  const changeMeasure = (next: Measurements) => {
    if (next.inseam >= next.height * 0.6) next = { ...next, inseam: Math.round(next.height * 0.6) - 1 };
    setM(next);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void saveSettings({ ...settingsRef.current, measurements: next }), 350);
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const setPhoto = async (f: File, cutout: boolean) => {
    setBusy(cutout ? 'Tolgo lo sfondo dalla foto…' : 'Salvo la foto…');
    try {
      let c = await blobToCanvas(f, 1600);
      if (cutout) c = await removeBg(c);
      const blob = await canvasToBlob(c, cutout ? 'image/png' : 'image/jpeg', 0.9);
      await saveSettings({ ...settings, photo: blob, base: 'photo' });
    } catch {
      setMsg('Non sono riuscito a usare questa foto. Riprova con una foto a figura intera.');
    }
    setBusy('');
  };

  return (
    <section className="page">
      <header className="page-head">
        <h1>Profilo</h1>
        <p className="sub">Il tuo lookbook e le tue misure</p>
      </header>

      <div className="stats">
        <div><b>{items.length}</b><span>{items.length === 1 ? 'capo' : 'capi'}</span></div>
        <div><b>{outfits.length}</b><span>outfit</span></div>
        <div>
          <b className="stat-color">{topColor ? <><i style={{ background: colorHexOf(topColor) }} />{topColor}</> : '—'}</b>
          <span>colore più presente</span>
        </div>
      </div>

      <h2 className="section-title">Lookbook</h2>
      {outfits.length === 0 ? (
        <div className="empty small card">
          <p>Gli outfit che salvi compaiono qui, divisi per occasione.</p>
          {onNewOutfit && <button className="btn primary" onClick={onNewOutfit}><Icon name="outfit" size={18} /> Crea il primo outfit</button>}
        </div>
      ) : (
        <>
          <Chips options={occList} value={occ} onChange={setOcc} counts={counts} />
          <ul className="grid outfits">
            {shown.map((o) => (
              <li key={o.id}>
                <button className="tile tall" onClick={() => onOpenOutfit(o.id)}>
                  <img src={outfitUrls.get(o.id)} alt="" loading="lazy" />
                  <span className="tile-name">{o.name}<small>{o.occasion}</small></span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="section-title">Su chi provare gli outfit</h2>
      <div className="seg" role="radiogroup" aria-label="Modello predefinito">
        <button role="radio" aria-checked={settings.base === 'mannequin'} className={settings.base === 'mannequin' ? 'on' : ''}
          onClick={() => saveSettings({ ...settings, base: 'mannequin' })}>Manichino</button>
        <button role="radio" aria-checked={settings.base === 'photo'} className={settings.base === 'photo' ? 'on' : ''}
          onClick={() => settings.photo ? saveSettings({ ...settings, base: 'photo' }) : photoInput.current?.click()}>La mia foto</button>
      </div>

      <div className="model-row">
        <figure className="model-card">
          <img src={mannequinUrl} alt="Manichino generato dalle misure" />
          <figcaption>Manichino</figcaption>
        </figure>
        <figure className="model-card">
          {photoUrl ? <img src={photoUrl} alt="La tua foto" /> : (
            <button className="model-empty" onClick={() => photoInput.current?.click()}><Icon name="camera" /><span>Aggiungi foto a figura intera</span></button>
          )}
          <figcaption>
            La mia foto
            {settings.photo && (
              <span className="row tight">
                <button className="link" onClick={() => photoInput.current?.click()}>Cambia</button>
                <button className="link" onClick={() => saveSettings({ ...settings, photo: undefined, base: 'mannequin' })}>Rimuovi</button>
              </span>
            )}
          </figcaption>
        </figure>
      </div>
      <input ref={photoInput} type="file" accept="image/*" hidden onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (f) void confirm({ title: 'Togliere lo sfondo?', body: 'Con lo sfondo tolto i capi si vedono meglio sulla tua figura.', ok: 'Togli lo sfondo', cancel: 'Tienila così' }).then((c) => setPhoto(f, c));
      }} />
      {busy && <p className="muted" aria-live="polite">{busy}</p>}
      <p className="hint">Foto e misure restano solo su questo telefono.</p>

      <h2 className="section-title">Le mie misure</h2>
      <div className="measures-wrap">
        <figure className="measure-preview" aria-hidden="true"><img src={mannequinUrl} alt="" /></figure>
        <div className="sliders column">
          {FIELDS.map(([k, label, min, max]) => (
            <label key={k} className="slider">
              <span className="slider-head"><span>{label}</span><output>{m[k]} cm</output></span>
              <input type="range" min={min} max={max} step={1} value={Math.min(max, Math.max(min, m[k]))}
                onChange={(e) => changeMeasure({ ...m, [k]: Number(e.target.value) })} />
            </label>
          ))}
        </div>
      </div>
      <p className="hint">Il manichino si aggiorna mentre muovi i cursori; le misure si salvano da sole.</p>

      <h2 className="section-title">Occasioni</h2>
      <div className="chips wrap">
        {settings.occasions.map((o) => (
          <span key={o} className="chip static">{o}
            {!counts[o] && settings.occasions.length > 1 && (
              <button className="chip-x" aria-label={`Rimuovi ${o}`}
                onClick={() => saveSettings({ ...settings, occasions: settings.occasions.filter((x) => x !== o) })}><Icon name="close" size={14} /></button>
            )}
          </span>
        ))}
      </div>
      <form className="row" onSubmit={(e) => {
        e.preventDefault();
        const n = newOcc.trim();
        if (n && !settings.occasions.includes(n)) void saveSettings({ ...settings, occasions: [...settings.occasions, n] });
        setNewOcc('');
      }}>
        <input className="grow" placeholder="Nuova occasione" value={newOcc} onChange={(e) => setNewOcc(e.target.value)} />
        <button className="btn" type="submit" disabled={!newOcc.trim()}>Aggiungi</button>
      </form>

      <h2 className="section-title">Backup</h2>
      <p className="hint">Tutto è salvato nel browser di questo telefono. Esporta un backup ogni tanto e tienilo su iCloud o Google Drive: ti serve se cambi telefono o cancelli i dati del browser.</p>
      <div className="row">
        <button className="btn" onClick={async () => {
          setBusy('Preparo il backup…');
          download(await exportBackup(), `armadio-backup-${new Date().toISOString().slice(0, 10)}.json`);
          setBusy('');
        }}>Esporta backup</button>
        <button className="btn ghost" onClick={() => backupInput.current?.click()}>Ripristina backup</button>
      </div>
      <input ref={backupInput} type="file" accept="application/json,.json" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f || !(await confirm({ title: 'Ripristinare il backup?', body: 'Sostituisce tutti i capi e gli outfit di questo telefono.', ok: 'Ripristina', danger: true }))) return;
        try { await importBackup(f); await reload(); setMsg('Backup ripristinato.'); }
        catch (err) { setMsg((err as Error).message || 'Backup non leggibile.'); }
      }} />
      {msg && <p className="notice" role="status" onClick={() => setMsg('')}>{msg}</p>}
      <p className="hint small">Lo scontorno usa la libreria open source @imgly/background-removal (licenza AGPL-3.0).</p>
    </section>
  );
}
