import { POSES } from './mannequin';
import type { Pose } from './types';
import { Chips } from './ui';

const SLIDERS: { key: keyof Pose; label: string; max: number }[] = [
  { key: 'armL', label: 'Braccio a sinistra', max: 70 },
  { key: 'elbowL', label: 'Gomito a sinistra', max: 130 },
  { key: 'armR', label: 'Braccio a destra', max: 70 },
  { key: 'elbowR', label: 'Gomito a destra', max: 130 },
  { key: 'legs', label: 'Gambe', max: 15 },
];

const same = (a: Pose, b: Pose) => (Object.keys(a) as (keyof Pose)[]).every((k) => Math.round(a[k]) === Math.round(b[k]));

export function PosePanel({ pose, onChange, onDone, onFit, canFit }: {
  pose: Pose; onChange: (p: Pose) => void; onDone: () => void; onFit: () => void; canFit: boolean;
}) {
  const current = POSES.find((p) => same(p.pose, pose))?.name ?? '';
  return (
    <div className="pose-panel">
      <div className="row">
        <h2 className="grow panel-title">Posa del manichino</h2>
        <button className="btn primary small" onClick={onDone}>Fatto</button>
      </div>
      <Chips options={POSES.map((p) => p.name)} value={current} onChange={(n) => onChange(POSES.find((p) => p.name === n)!.pose)} />
      <div className="sliders">
        {SLIDERS.map((s) => (
          <label key={s.key} className={s.key === 'legs' ? 'slider wide' : 'slider'}>
            <span className="slider-head"><span>{s.label}</span><output>{Math.round(pose[s.key])}°</output></span>
            <input type="range" min={0} max={s.max} value={pose[s.key]}
              onChange={(e) => onChange({ ...pose, [s.key]: Number(e.target.value) })} />
          </label>
        ))}
      </div>
      {canFit && <button className="btn" onClick={onFit}>Adatta i capi alla posa</button>}
      <p className="hint">Adatta riposiziona maglie, vestiti, gonne, pantaloni e scarpe sul manichino. Le rifiniture le fai con Modella.</p>
    </div>
  );
}
