import { useMemo, useRef, useState } from 'react';
import { exportBackup, importBackup } from './db';
import { useBlobUrl } from './hooks';
import { blobToCanvas, canvasToBlob, removeBg } from './imaging';
import { mannequinSvg, svgToDataUrl } from './mannequin';
import { useStore } from './store';
import type { Measurements } from './types';
import { Chips, download, Icon } from './ui';

const ALL = 'Tutte';

const FIELDS: [keyof Measurements, string][] = [
  ['height', 'Altezza'],
  ['shoulders', 'Larghezza spalle'],
  ['bust', 'Seno / torace'],
  ['waist', 'Vita'],
  ['hips', 'Fianchi'],
  ['inseam', 'Interno gamba'],
];

export function Profile({ onOpenOutfit }: { onOpenOutfit: (id: string) => void }) {
  const { outfits, outfitUrls, settings, saveSettings, reload, items } = useStore();
  const [occ, setOcc] = useState(ALL);
  const [m, setM] = useState(settings.measurements);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [newOcc, setNewOcc] = useState('');
  const photoInput = useRef<HTMLInputElement>(null);
  const backupInput = useRef<HTMLInputElement>(null);
  const photoUrl = useBlobUrl(settings.photo);
  const mannequinUrl = useMemo(() => svgToDataUrl(mannequinSvg(m)), [m]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { [ALL]: outfits.length };
    for (const o of outfits) c[o.occasion] = (c[o.occasion] ?? 0) + 1;
    return c;
  }, [outfits]);
  const occList = [ALL, ...settings.occasions.filter((o) => counts[o])];
  const shown = outfits.filter((o) => occ === ALL || o.occasion === occ);
  const dirty = FIELDS.some(([k]) => m[k] !== settings.measurements[k]);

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
        <p className="sub">{items.length === 1 ? "1 capo" : `${items.length} capi`} e {outfits.length} outfit</p>
      </header>

      <h2 className="section-title">I tuoi outfit</h2>
      {outfits.length === 0 ? (
        <p className="muted pad">Gli outfit che salvi nella sezione Outfit compaiono qui, divisi per occasione.</p>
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
        if (f) void setPhoto(f, confirm('Tolgo lo sfondo dalla foto? Così i capi si vedono meglio.'));
      }} />
      {busy && <p className="muted" aria-live="polite">{busy}</p>}
      <p className="hint">Foto e misure restano solo su questo telefono.</p>

      <h2 className="section-title">Le mie misure</h2>
      <div className="measures">
        {FIELDS.map(([k, label]) => (
          <label key={k} className="measure">
            <span>{label}</span>
            <span className="measure-in">
              <input type="number" inputMode="decimal" min={20} max={250} value={m[k]}
                onChange={(e) => setM({ ...m, [k]: Number(e.target.value) || 0 })} />
              <small>cm</small>
            </span>
          </label>
        ))}
      </div>
      {dirty && (
        <div className="row">
          <button className="btn ghost" onClick={() => setM(settings.measurements)}>Annulla</button>
          <button className="btn primary" onClick={() => {
            const ok = FIELDS.every(([k]) => m[k] >= 20 && m[k] <= 250) && m.inseam < m.height;
            if (ok) void saveSettings({ ...settings, measurements: m });
            else setMsg('Controlla le misure: devono essere tra 20 e 250 cm e l\'interno gamba minore dell\'altezza.');
          }}>Salva misure</button>
        </div>
      )}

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
        if (!f || !confirm('Il backup sostituisce tutti i capi e gli outfit di questo telefono. Continuare?')) return;
        try { await importBackup(f); await reload(); setMsg('Backup ripristinato.'); }
        catch (err) { setMsg((err as Error).message || 'Backup non leggibile.'); }
      }} />
      {msg && <p className="notice" role="status" onClick={() => setMsg('')}>{msg}</p>}
      <p className="hint small">Lo scontorno usa la libreria open source @imgly/background-removal (licenza AGPL-3.0).</p>
    </section>
  );
}
