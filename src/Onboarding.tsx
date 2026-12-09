import { useState } from 'react';
import { Icon } from './ui';

const STEPS = [
  {
    title: 'Fotografa i tuoi capi',
    body: 'Scatta una foto su uno sfondo chiaro: lo sfondo lo tolgo io e il capo finisce appeso nell\'armadio.',
    art: 'camera',
  },
  {
    title: 'Provali addosso',
    body: 'Combina maglie, pantaloni e scarpe sul manichino con le tue misure, oppure sulla tua foto.',
    art: 'outfit',
  },
  {
    title: 'Salva i tuoi look',
    body: 'Ritrovi gli outfit nel profilo, divisi per occasione. Tutto resta sul tuo telefono.',
    art: 'heart',
  },
];

export const onboarded = () => {
  try { return localStorage.getItem('armadio-onboarded') === '1'; } catch { return true; }
};

export function Onboarding({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const s = STEPS[i];
  const finish = () => {
    try { localStorage.setItem('armadio-onboarded', '1'); } catch { /* niente */ }
    onDone();
  };
  return (
    <div className="onboarding" role="dialog" aria-modal="true" aria-label="Benvenuto in Armadio">
      <button className="skip" onClick={finish}>Salta</button>
      <div className="ob-art" key={i} aria-hidden="true">
        <span className="ob-tape" />
        <span className="ob-circle"><Icon name={s.art} size={64} /></span>
      </div>
      <div className="ob-text" key={`t${i}`}>
        <h1>{s.title}</h1>
        <p>{s.body}</p>
      </div>
      <div className="ob-foot">
        <div className="dots" aria-label={`Passo ${i + 1} di ${STEPS.length}`}>
          {STEPS.map((_, k) => <span key={k} className={k === i ? 'on' : ''} />)}
        </div>
        <button className="btn primary big" onClick={() => (i < STEPS.length - 1 ? setI(i + 1) : finish())}>
          {i < STEPS.length - 1 ? 'Avanti' : 'Inizia'}
        </button>
      </div>
    </div>
  );
}
