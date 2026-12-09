import { useRef, useState } from 'react';
import { uid } from './db';
import { useBlobUrl } from './hooks';
import {
  blobToCanvas, canvasToBlob, cloneCanvas, COLOR_NAMES, colorHexOf, dominantColor,
  fetchImage, readClipboardImage, removeBg, trimCanvas,
} from './imaging';
import { MaskEditor } from './MaskEditor';
import { useStore } from './store';
import { SEASONS, type Item } from './types';
import { Field, haptic, Icon, Sheet, useFeedback } from './ui';

type Draft = Omit<Item, 'image' | 'w' | 'h'>;

export function ItemSheet({ item, defaultCategory, onClose }: {
  item?: Item; defaultCategory?: string; onClose: () => void;
}) {
  const { settings, saveItem, removeItem, saveSettings } = useStore();
  const { toast, confirm } = useFeedback();
  const [step, setStep] = useState<'source' | 'working' | 'edit' | 'mask'>(item ? 'edit' : 'source');
  const [cutout, setCutout] = useState(true);
  const [progress, setProgress] = useState<{ f: number; phase: string }>({ f: 0, phase: '' });
  const [error, setError] = useState('');
  const [url, setUrl] = useState('');
  const original = useRef<HTMLCanvasElement | null>(null);
  const [result, setResult] = useState<HTMLCanvasElement | null>(null);
  const [preview, setPreview] = useState<Blob | undefined>(item?.image);
  const previewUrl = useBlobUrl(preview);
  const [d, setD] = useState<Draft>(
    item ?? {
      id: uid(), name: '', category: defaultCategory ?? settings.categories[0], color: '', colorHex: '#999999',
      seasons: [], brand: '', size: '', notes: '', createdAt: Date.now(),
    },
  );
  const [newCat, setNewCat] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const refreshPreview = async (c: HTMLCanvasElement) => {
    setResult(c);
    setPreview(await canvasToBlob(trimCanvas(c)));
  };

  const process = async (blob: Blob) => {
    setError('');
    setStep('working');
    try {
      const src = await blobToCanvas(blob, 1280);
      original.current = src;
      let out = cloneCanvas(src);
      if (cutout) {
        out = await removeBg(src, (f, phase) => setProgress({ f, phase }));
      }
      const col = dominantColor(out);
      setD((x) => ({ ...x, color: x.color || col.name, colorHex: col.hex }));
      await refreshPreview(out);
      setStep('edit');
    } catch (e) {
      console.error(e);
      setError(
        cutout
          ? 'Lo scontorno non è riuscito. Controlla la connessione la prima volta (serve a scaricare il modello) oppure togli la spunta da "Rimuovi lo sfondo in automatico".'
          : (e as Error).message,
      );
      setStep('source');
    }
  };

  const fromSource = async (get: () => Promise<Blob>) => {
    try { await process(await get()); } catch (e) { setError((e as Error).message); setStep('source'); }
  };

  const save = async () => {
    if (!preview) return;
    const c = await blobToCanvas(preview, 4000);
    await saveItem({ ...d, name: d.name.trim() || d.category, image: preview, w: c.width, h: c.height });
    haptic(15);
    toast(item ? 'Modifiche salvate' : 'Aggiunto all\'armadio', item ? 'check' : 'hanger');
    onClose();
  };

  const addCategory = async () => {
    const n = newCat.trim();
    if (!n || settings.categories.includes(n)) return;
    await saveSettings({ ...settings, categories: [...settings.categories, n] });
    setD({ ...d, category: n });
    setNewCat('');
  };

  if (step === 'mask' && original.current && result) {
    return (
      <Sheet title="Ritocca lo scontorno" onClose={() => setStep('edit')}>
        <MaskEditor original={original.current} result={result} onCancel={() => setStep('edit')}
          onDone={async (c) => { await refreshPreview(c); setStep('edit'); }} />
      </Sheet>
    );
  }

  return (
    <Sheet
      title={item ? 'Modifica capo' : 'Nuovo capo'}
      onClose={onClose}
      footer={step === 'edit' && (
        <>
          {item && (
            <button className="btn danger ghost" onClick={async () => {
              if (await confirm({ title: 'Eliminare questo capo?', body: 'Sparirà anche dagli outfit in cui lo usi.', ok: 'Elimina', danger: true })) {
                await removeItem(item.id); toast('Capo eliminato', 'trash'); onClose();
              }
            }}><Icon name="trash" size={18} /> Elimina</button>
          )}
          <span className="grow" />
          <button className="btn primary" onClick={save}>Salva nell'armadio</button>
        </>
      )}
    >
      {step === 'source' && (
        <div className="stack">
          <input ref={fileRef} type="file" accept="image/*" hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void process(f); e.target.value = ''; }} />
          <button className="source-btn" onClick={() => fileRef.current?.click()}>
            <Icon name="camera" /><span><b>Foto o fotocamera</b><small>Scatta il capo su uno sfondo uniforme, oppure sceglilo dalla galleria</small></span>
          </button>
          <button className="source-btn" onClick={() => fromSource(readClipboardImage)}>
            <Icon name="paste" /><span><b>Incolla immagine</b><small>Copia un'immagine da un sito o da un'altra app</small></span>
          </button>
          <div className="source-btn as-form">
            <Icon name="link" />
            <form className="url-form" onSubmit={(e) => { e.preventDefault(); if (url) void fromSource(() => fetchImage(url)); }}>
              <b>Link a un'immagine</b>
              <div className="row">
                <input type="url" inputMode="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
                <button className="btn" type="submit" disabled={!url}>Apri</button>
              </div>
            </form>
          </div>
          <label className="toggle">
            <input type="checkbox" checked={cutout} onChange={(e) => setCutout(e.target.checked)} />
            <span>Rimuovi lo sfondo in automatico</span>
          </label>
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      )}

      {step === 'working' && (
        <div className="working" aria-live="polite">
          <div className="tape-progress"><div style={{ width: `${Math.round(progress.f * 100)}%` }} /></div>
          <p>{progress.phase === 'download'
            ? `Scarico il modello per lo scontorno (solo la prima volta): ${Math.round(progress.f * 100)}%`
            : 'Tolgo lo sfondo…'}</p>
        </div>
      )}

      {step === 'edit' && (
        <div className="stack">
          <div className="item-preview checker">
            {previewUrl && <img src={previewUrl} alt="Anteprima del capo" />}
          </div>
          {result && original.current && (
            <button className="btn ghost small" onClick={() => setStep('mask')}><Icon name="brush" size={18} /> Ritocca lo scontorno</button>
          )}
          <Field label="Nome">
            <input value={d.name} placeholder="Es. camicia di lino" onChange={(e) => setD({ ...d, name: e.target.value })} />
          </Field>
          <Field label="Categoria">
            <select value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })}>
              {settings.categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <div className="row">
            <input className="grow" placeholder="Nuova categoria" value={newCat} onChange={(e) => setNewCat(e.target.value)} />
            <button className="btn" onClick={addCategory} disabled={!newCat.trim()}>Aggiungi</button>
          </div>
          <Field label="Colore">
            <div className="row">
              <span className="swatch" style={{ background: d.color ? colorHexOf(d.color) : d.colorHex }} />
              <select className="grow" value={d.color} onChange={(e) => setD({ ...d, color: e.target.value })}>
                <option value="">—</option>
                {COLOR_NAMES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          </Field>
          <fieldset className="field">
            <span>Stagione</span>
            <div className="chips wrap">
              {SEASONS.map((s) => {
                const on = d.seasons.includes(s);
                return (
                  <button key={s} type="button" aria-pressed={on} className={on ? 'chip on' : 'chip'}
                    onClick={() => setD({ ...d, seasons: on ? d.seasons.filter((x) => x !== s) : [...d.seasons, s] })}>{s}</button>
                );
              })}
            </div>
          </fieldset>
          <div className="two">
            <Field label="Marca"><input value={d.brand} onChange={(e) => setD({ ...d, brand: e.target.value })} /></Field>
            <Field label="Taglia"><input value={d.size} onChange={(e) => setD({ ...d, size: e.target.value })} /></Field>
          </div>
          <Field label="Note"><textarea rows={2} value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} /></Field>
        </div>
      )}
    </Sheet>
  );
}
