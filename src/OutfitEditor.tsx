import Konva from 'konva';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Circle, Group, Image as KImage, Layer as KLayer, Line, Rect, Stage, Text, Transformer } from 'react-konva';
import { uid } from './db';
import { useBlobUrl, useHtmlImage } from './hooks';
import { bodyGeometry, DEFAULT_POSE, defaultPlacement, mannequinSvg, svgToDataUrl } from './mannequin';
import { PosePanel } from './PosePanel';
import { useStore } from './store';
import { STAGE_H, STAGE_W, type Base, type Item, type Layer, type Outfit, type Pose } from './types';
import { Chips, Field, haptic, Icon, Sheet, useFeedback } from './ui';
import { COLS, defaultMesh, isDefaultMesh, renderWarp, ROWS } from './warp';

const TAPE = '#efc13a';
const INK = '#1f2b3a';

const SHADOW = { shadowColor: '#0d1620', shadowBlur: 16, shadowOpacity: 0.28, shadowOffsetX: 0, shadowOffsetY: 5 };

function LayerNode({ layer, url, selected, shaping, scale, attach, onSelect, onChange }: {
  layer: Layer; url?: string; selected: boolean; shaping: boolean; scale: number;
  attach: (node: Konva.Group) => void;
  onSelect: () => void; onChange: (l: Layer) => void;
}) {
  const img = useHtmlImage(url);
  const groupRef = useRef<Konva.Group>(null);
  const imgRef = useRef<Konva.Image>(null);
  const appeared = useRef(false);
  const [live, setLive] = useState<number[] | null>(null);
  const mesh = live ?? layer.mesh ?? defaultMesh();
  // durante il trascinamento dei punti: anteprima più leggera
  const warped = useMemo(() => (img ? renderWarp(img, mesh, live ? 420 : 760) : null), [img, mesh, live]);

  useEffect(() => { if (selected && !shaping && groupRef.current) attach(groupRef.current); }, [selected, shaping, img, attach, layer]);

  // il tocco vale solo sui pixel visibili del capo, non sul riquadro trasparente
  useEffect(() => {
    const n = imgRef.current;
    if (!n || !warped || live) return;
    n.clearCache();
    n.cache({ pixelRatio: Math.min(1, 1.5 * scale) + 0.2 });
    n.drawHitFromCache(30);
  }, [warped, live, layer.w, layer.h, scale]);

  // il capo "cade" sulla figura quando lo indossi
  useEffect(() => {
    const n = groupRef.current;
    if (!n || !img || appeared.current) return;
    appeared.current = true;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    n.opacity(0); n.y(layer.y - 26);
    n.to({ opacity: 1, y: layer.y, duration: 0.32, easing: Konva.Easings.BackEaseOut });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img]);

  if (!img || !warped) return null;
  const [u0, v0, u1, v1] = warped.box;
  const r = 11 / Math.max(scale, 0.3);
  const pts = [] as { i: number; x: number; y: number }[];
  for (let k = 0; k < mesh.length / 2; k++) pts.push({ i: k, x: mesh[k * 2] * layer.w, y: mesh[k * 2 + 1] * layer.h });

  return (
    <Group
      ref={groupRef}
      x={layer.x} y={layer.y}
      offsetX={layer.w / 2} offsetY={layer.h / 2}
      rotation={layer.rotation}
      scaleX={layer.flip ? -1 : 1}
      draggable={!shaping}
      onMouseDown={onSelect}
      onTouchStart={onSelect}
      onDragEnd={(e) => { const g = groupRef.current; if (g && (e.target as unknown) === g) onChange({ ...layer, x: g.x(), y: g.y() }); }}
      onTransformEnd={() => {
        const n = groupRef.current!;
        const sx = Math.abs(n.scaleX()), sy = Math.abs(n.scaleY());
        const w = Math.max(20, layer.w * sx), h = Math.max(20, layer.h * sy);
        n.scaleX(layer.flip ? -1 : 1);
        n.scaleY(1);
        onChange({ ...layer, x: n.x(), y: n.y(), w, h, rotation: n.rotation() });
      }}
    >
      <KImage ref={imgRef} image={warped.canvas} x={u0 * layer.w} y={v0 * layer.h}
        width={(u1 - u0) * layer.w} height={(v1 - v0) * layer.h} {...SHADOW} />
      {shaping && selected && (
        <>
          {Array.from({ length: ROWS }, (_, j) => (
            <Line key={`r${j}`} listening={false} stroke={INK} strokeWidth={1.4 / scale} dash={[4 / scale, 4 / scale]}
              points={pts.slice(j * COLS, j * COLS + COLS).flatMap((p) => [p.x, p.y])} />
          ))}
          {Array.from({ length: COLS }, (_, i) => (
            <Line key={`c${i}`} listening={false} stroke={INK} strokeWidth={1.4 / scale} dash={[4 / scale, 4 / scale]}
              points={pts.filter((p) => p.i % COLS === i).flatMap((p) => [p.x, p.y])} />
          ))}
          {pts.map((p) => (
            <Circle key={p.i} x={p.x} y={p.y} radius={r} fill={TAPE} stroke={INK} strokeWidth={2 / scale}
              hitStrokeWidth={r * 2.4} draggable
              onDragMove={(e) => {
                const m = [...mesh];
                m[p.i * 2] = e.target.x() / layer.w;
                m[p.i * 2 + 1] = e.target.y() / layer.h;
                setLive(m);
              }}
              onDragEnd={() => { if (live) onChange({ ...layer, mesh: live }); setLive(null); }} />
          ))}
        </>
      )}
    </Group>
  );
}

function Ruler({ heightCm }: { heightCm: number }) {
  const ticks = [];
  const x0 = 10, wTape = 30;
  // geometria con altezza reale: la scala parte dai piedi
  const g = bodyGeometry({ height: heightCm, shoulders: 40, bust: 90, waist: 70, hips: 95, inseam: 78 });
  for (let cm = 0; cm <= heightCm + 5; cm += 5) {
    const y = g.feetY - cm * g.px;
    if (y < 4) break;
    const major = cm % 10 === 0;
    ticks.push(<Line key={cm} points={[x0 + wTape, y, x0 + wTape - (major ? 12 : 6), y]} stroke={INK} strokeWidth={1.2} />);
    if (cm % 20 === 0 && cm > 0) {
      ticks.push(<Text key={`t${cm}`} x={x0 + 2} y={y - 6} text={String(cm)} fontSize={11} fontFamily="Figtree Variable, sans-serif" fill={INK} />);
    }
  }
  return (
    <Group listening={false}>
      <Rect x={x0} y={Math.max(4, g.feetY - (heightCm + 5) * g.px)} width={wTape} height={g.feetY - Math.max(4, g.feetY - (heightCm + 5) * g.px)} fill={TAPE} cornerRadius={3} />
      {ticks}
    </Group>
  );
}

function SaveSheet({ initial, occasions, isEdit, onSave, onClose }: {
  initial: { name: string; occasion: string }; occasions: string[]; isEdit: boolean;
  onSave: (name: string, occasion: string, asNew: boolean) => void; onClose: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [occ, setOcc] = useState(initial.occasion || occasions[0]);
  return (
    <Sheet title="Salva outfit" onClose={onClose} footer={
      <>
        {isEdit && <button className="btn ghost" onClick={() => onSave(name, occ, true)}>Salva come nuovo</button>}
        <span className="grow" />
        <button className="btn primary" onClick={() => onSave(name, occ, false)}>Salva</button>
      </>
    }>
      <div className="stack">
        <Field label="Nome"><input autoFocus value={name} placeholder="Es. Riunione del lunedì" onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Occasione">
          <select value={occ} onChange={(e) => setOcc(e.target.value)}>
            {occasions.map((o) => <option key={o}>{o}</option>)}
          </select>
        </Field>
      </div>
    </Sheet>
  );
}

type Hist = { now: Layer[]; past: Layer[][]; future: Layer[][] };

export function OutfitEditor({ outfitId, onOpen, onSaved }: {
  outfitId: string | null; onOpen: (id: string | null) => void; onSaved: () => void;
}) {
  const { items, itemUrls, settings, outfits, saveOutfit, removeOutfit, saveSettings } = useStore();
  const { toast, confirm } = useFeedback();
  const existing = outfits.find((o) => o.id === outfitId);
  const [hist, setHist] = useState<Hist>({ now: [], past: [], future: [] });
  const [base, setBase] = useState<Base>(settings.photo ? settings.base : 'mannequin');
  const [pose, setPose] = useState<Pose>(settings.pose ?? DEFAULT_POSE);
  const [posing, setPosing] = useState(false);
  const [selKey, setSelKey] = useState<string | null>(null);
  const [cat, setCat] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [celebrate, setCelebrate] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const [width, setWidth] = useState(360);

  // carica l'outfit aperto
  useEffect(() => {
    setHist({ now: existing?.layers ?? [], past: [], future: [] });
    setSelKey(null);
    if (existing) setBase(existing.base === 'photo' && !settings.photo ? 'mannequin' : existing.base);
    setPose(existing?.pose ?? settings.pose ?? DEFAULT_POSE);
    setPosing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outfitId]);

  useLayoutEffect(() => {
    const el = wrapRef.current!;
    const ro = new ResizeObserver(() => {
      const maxByHeight = (window.innerHeight - 330) * (STAGE_W / STAGE_H);
      setWidth(Math.max(240, Math.min(el.clientWidth, maxByHeight, 520)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = width / STAGE_W;
  const photoUrl = useBlobUrl(settings.photo);
  const photo = useHtmlImage(base === 'photo' ? photoUrl : undefined);
  const mannequinUrl = useMemo(() => svgToDataUrl(mannequinSvg(settings.measurements, pose)), [settings.measurements, pose]);
  const mannequin = useHtmlImage(base === 'mannequin' ? mannequinUrl : undefined);

  const photoRect = useMemo(() => {
    if (!photo) return null;
    const s = Math.min(STAGE_W / photo.naturalWidth, STAGE_H / photo.naturalHeight);
    const w = photo.naturalWidth * s, h = photo.naturalHeight * s;
    return { x: (STAGE_W - w) / 2, y: (STAGE_H - h) / 2, w, h };
  }, [photo]);

  const commit = (now: Layer[]) => setHist((h) => ({ now, past: [...h.past.slice(-40), h.now], future: [] }));
  const undo = () => setHist((h) => h.past.length ? { now: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.now, ...h.future] } : h);
  const redo = () => setHist((h) => h.future.length ? { now: h.future[0], past: [...h.past, h.now], future: h.future.slice(1) } : h);

  const layers = hist.now.filter((l) => itemUrls.has(l.itemId));
  const sel = layers.find((l) => l.key === selKey);

  const [shaping, setShaping] = useState(false);
  useEffect(() => { if (!selKey) setShaping(false); }, [selKey]);
  useEffect(() => { if (shaping) trRef.current?.nodes([]); }, [shaping]);
  const onSelectNode = useMemo(() => (n: Konva.Group) => {
    const tr = trRef.current;
    if (!tr) return;
    tr.nodes([n]);
    tr.getLayer()?.batchDraw();
  }, []);
  useEffect(() => { if (!selKey) trRef.current?.nodes([]); }, [selKey]);

  const addItem = (i: Item) => {
    const p = defaultPlacement(i, settings.measurements);
    let { x, y, w, h } = p;
    if (base === 'photo' && photoRect) {
      // adatta la posizione al riquadro della foto
      x = photoRect.x + (x / STAGE_W) * photoRect.w;
      y = photoRect.y + (y / STAGE_H) * photoRect.h;
      w *= photoRect.h / STAGE_H; h *= photoRect.h / STAGE_H;
    }
    const l: Layer = { key: uid(), itemId: i.id, x, y, w, h, rotation: 0, flip: false };
    commit([...hist.now, l]);
    setSelKey(l.key);
  };

  const update = (l: Layer) => commit(hist.now.map((x) => (x.key === l.key ? l : x)));
  const move = (dir: 1 | -1) => {
    if (!sel) return;
    const arr = [...hist.now];
    const i = arr.findIndex((x) => x.key === sel.key);
    const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    commit(arr);
  };

  const flash = (t: string, icon = 'check') => toast(t, icon);

  const doSave = async (name: string, occasion: string, asNew: boolean) => {
    setSelKey(null);
    trRef.current?.nodes([]);
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    const stage = stageRef.current!;
    const preview = await new Promise<Blob>((res) =>
      stage.toBlob({ pixelRatio: 450 / (STAGE_W * scale), mimeType: 'image/jpeg', quality: 0.86, callback: (b) => res(b as Blob) }));
    const now = Date.now();
    const o: Outfit = {
      id: existing && !asNew ? existing.id : uid(),
      name: name.trim() || 'Outfit senza nome',
      occasion, base, layers: hist.now, pose, preview,
      createdAt: existing && !asNew ? existing.createdAt : now,
      updatedAt: now,
    };
    await saveOutfit(o);
    setSaving(false);
    onOpen(o.id);
    haptic([12, 40, 18]);
    setCelebrate(Date.now());
    setTimeout(() => setCelebrate(0), 1300);
    flash(existing && !asNew ? 'Outfit aggiornato' : 'Outfit salvato nel profilo', 'heart');
    onSaved();
  };

  const usedCats = settings.categories.filter((c) => items.some((i) => i.category === c));
  const pickerCat = usedCats.includes(cat) ? cat : usedCats[0] ?? '';
  const pickerItems = items.filter((i) => i.category === pickerCat);

  return (
    <section className="page editor">
      <header className="page-head row">
        <div className="grow">
          <h1>{existing ? existing.name : 'Nuovo outfit'}</h1>
          <p className="sub">{existing ? existing.occasion : 'Non ancora salvato'}</p>
        </div>
        <button className="icon-btn" onClick={undo} disabled={!hist.past.length} aria-label="Annulla"><Icon name="undo" /></button>
        <button className="icon-btn" onClick={redo} disabled={!hist.future.length} aria-label="Ripeti"><Icon name="redo" /></button>
        <button className="btn primary" onClick={() => setSaving(true)} disabled={!hist.now.length}>Salva</button>
      </header>

      <div className="editor-bar">
        <div className="seg small" role="radiogroup" aria-label="Su chi provare">
          <button role="radio" aria-checked={base === 'mannequin'} className={base === 'mannequin' ? 'on' : ''} onClick={() => setBase('mannequin')}>Manichino</button>
          <button role="radio" aria-checked={base === 'photo'} className={base === 'photo' ? 'on' : ''}
            onClick={() => settings.photo ? setBase('photo') : flash('Aggiungi la tua foto nel Profilo', 'camera')}>La mia foto</button>
        </div>
        {base === 'mannequin' && (
          <button className={posing ? 'btn small on-tape' : 'btn small'} aria-pressed={posing}
            onClick={() => { setSelKey(null); setPosing((v) => !v); }}>Posa</button>
        )}
        <span className="grow" />
        {existing && (
          <>
            <button className="icon-btn soft" aria-label="Nuovo outfit" onClick={() => onOpen(null)}><Icon name="plus" size={20} /></button>
            <button className="icon-btn" aria-label="Elimina outfit" onClick={async () => {
              if (await confirm({ title: `Eliminare "${existing.name}"?`, body: 'L\'outfit sparisce dal profilo. I capi restano nell\'armadio.', ok: 'Elimina', danger: true })) {
                await removeOutfit(existing.id); onOpen(null); toast('Outfit eliminato', 'trash');
              }
            }}><Icon name="trash" size={20} /></button>
          </>
        )}
      </div>

      <div className="stage-wrap" ref={wrapRef}>
        <div className="stage" style={{ width, height: width * (STAGE_H / STAGE_W) }}>
          <Stage ref={stageRef} width={width} height={width * (STAGE_H / STAGE_W)} scaleX={scale} scaleY={scale}
            onMouseDown={(e) => { if (e.target === e.target.getStage() || e.target.name() === 'bg') setSelKey(null); }}
            onTouchStart={(e) => { if (e.target === e.target.getStage() || e.target.name() === 'bg') setSelKey(null); }}>
            <KLayer>
              <Rect name="bg" width={STAGE_W} height={STAGE_H} fill="#e4e8e3" />
              {base === 'photo' && photo && photoRect && (
                <KImage name="bg" image={photo} x={photoRect.x} y={photoRect.y} width={photoRect.w} height={photoRect.h} />
              )}
              {base === 'mannequin' && mannequin && (
                <>
                  <KImage name="bg" image={mannequin} width={STAGE_W} height={STAGE_H} />
                  <Ruler heightCm={settings.measurements.height} />
                </>
              )}
            </KLayer>
            <KLayer>
              {layers.map((l) => (
                <LayerNode key={l.key} layer={l} url={itemUrls.get(l.itemId)} selected={l.key === selKey}
                  shaping={shaping} scale={scale} attach={onSelectNode}
                  onSelect={() => { if (!shaping) setSelKey(l.key); }} onChange={update} />
              ))}
              <Transformer ref={trRef} rotateEnabled keepRatio={false} anchorSize={16} anchorCornerRadius={8}
                borderStroke={INK} anchorStroke={INK} anchorFill={TAPE} rotateAnchorOffset={28}
                boundBoxFunc={(o, n) => (n.width < 20 || n.height < 20 ? o : n)} />
            </KLayer>
          </Stage>
        </div>
        {celebrate > 0 && (
          <div className="saved-stamp" key={celebrate} aria-hidden="true"><Icon name="check" size={34} /></div>
        )}
        {layers.length === 0 && (
          <div className="stage-hint" aria-hidden="true">
            <Icon name="arrow" size={18} />
            <span>Scegli un capo qui sotto per indossarlo</span>
          </div>
        )}
      </div>

      {posing && base === 'mannequin' ? (
        <PosePanel pose={pose} onChange={setPose} onDone={() => { setPosing(false); void saveSettings({ ...settings, pose }); }} />
      ) : (
        <>
      <div className="tools" aria-label="Capo selezionato">
        {sel && shaping ? (
          <>
            <p className="muted tools-hint">Trascina i punti gialli per adattare il capo al corpo.</p>
            <button className="tool" disabled={isDefaultMesh(sel.mesh)} onClick={() => update({ ...sel, mesh: undefined })}><Icon name="reset" size={20} /><span>Ripristina</span></button>
            <button className="tool" onClick={() => setShaping(false)}><Icon name="check" size={20} /><span>Fatto</span></button>
          </>
        ) : sel ? (
          <>
            <button className="tool" onClick={() => setShaping(true)}><Icon name="mesh" size={20} /><span>Modella</span></button>
            <button className="tool" onClick={() => move(1)}><Icon name="up" size={20} /><span>Sopra</span></button>
            <button className="tool" onClick={() => move(-1)}><Icon name="down" size={20} /><span>Sotto</span></button>
            <button className="tool" onClick={() => update({ ...sel, flip: !sel.flip })}><Icon name="flip" size={20} /><span>Specchia</span></button>
            <button className="tool" onClick={() => { commit(hist.now.filter((x) => x.key !== sel.key)); setSelKey(null); }}><Icon name="trash" size={20} /><span>Togli</span></button>
          </>
        ) : (
          <p className="muted">{layers.length ? 'Tocca un capo per spostarlo, ruotarlo o ridimensionarlo dagli angoli. Con Modella lo pieghi sul corpo.' : ''}</p>
        )}
      </div>

      <div className="picker">
        {items.length === 0 ? (
          <p className="muted pad">Aggiungi qualche capo nell'Armadio per iniziare.</p>
        ) : (
          <>
            <Chips options={usedCats} value={pickerCat} onChange={setCat} />
            <ul className="strip">
              {pickerItems.map((i) => (
                <li key={i.id}>
                  <button className="strip-tile" onClick={() => addItem(i)} aria-label={`Indossa ${i.name}`}>
                    <img src={itemUrls.get(i.id)} alt="" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
        </>
      )}

      {saving && (
        <SaveSheet initial={{ name: existing?.name ?? '', occasion: existing?.occasion ?? '' }} occasions={settings.occasions}
          isEdit={!!existing} onSave={doSave} onClose={() => setSaving(false)} />
      )}
    </section>
  );
}
