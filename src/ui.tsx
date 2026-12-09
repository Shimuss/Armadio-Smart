import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

const paths: Record<string, ReactNode> = {
  hanger: <path d="M12 6.5a2 2 0 1 1 2-2M12 6.5V8l9 6.5a1.4 1.4 0 0 1-.8 2.5H3.8a1.4 1.4 0 0 1-.8-2.5L12 8" />,
  outfit: <path d="M8 3 4 5.5l1.5 4L7 9v11h10V9l1.5.5 1.5-4L16 3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3Z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.2-4 4.2-6 8-6s6.8 2 8 6" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  undo: <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
  redo: <path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />,
  flip: <path d="M12 3v18M8 7 3 12l5 5V7ZM16 7l5 5-5 5V7Z" />,
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  paste: <><path d="M9 4h6v3H9z" /><path d="M9 5H6v16h12V5h-3" /></>,
  check: <path d="m5 12 5 5 9-10" />,
  minus: <path d="M5 12h14" />,
  brush: <path d="M14 4l6 6-8 8H6v-6l8-8ZM4 20h4" />,
  search: <><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></>,
  mesh: <path d="M4 5c5 2 11 2 16 0M4 12c5 2 11 2 16 0M4 19c5 2 11 2 16 0M6 4v16M12 5.5v15M18 4v16" />,
  reset: <path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4" />,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  rail: <><path d="M3 5h18" /><path d="M7 5v2a1.5 1.5 0 1 0 0 3l-3 3h6l-3-3M17 5v2a1.5 1.5 0 1 0 0 3l-3 3h6l-3-3" /></>,
  sparkle: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V4H4v12h4" /></>,
};

export function Icon({ name, size = 22 }: { name: keyof typeof paths | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function Sheet({ title, onClose, children, footer }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode;
}) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y0: number; dy: number } | null>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.body.classList.add('locked');
    return () => { window.removeEventListener('keydown', k); document.body.classList.remove('locked'); };
  }, [onClose]);
  // trascina la maniglia verso il basso per chiudere
  const onDown = (e: React.PointerEvent) => {
    drag.current = { y0: e.clientY, dy: 0 };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || !sheetRef.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.y0);
    sheetRef.current.style.transform = `translateY(${drag.current.dy}px)`;
  };
  const onUp = () => {
    if (!drag.current || !sheetRef.current) return;
    const far = drag.current.dy > 110;
    sheetRef.current.style.transition = 'transform .2s ease';
    sheetRef.current.style.transform = far ? 'translateY(100%)' : '';
    const el = sheetRef.current;
    setTimeout(() => { el.style.transition = ''; if (far) onClose(); }, 200);
    drag.current = null;
  };
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div ref={sheetRef} className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <span aria-hidden="true" />
        </div>
        <header className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn soft" onClick={onClose} aria-label="Chiudi"><Icon name="close" size={20} /></button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </div>
    </div>
  );
}

/* ---------- vibrazione, avvisi e conferme ---------- */

export const haptic = (ms: number | number[] = 10) => { try { navigator.vibrate?.(ms); } catch { /* non supportato */ } };

type Confirm = { title: string; body?: string; ok: string; cancel?: string; danger?: boolean };
type Toast = { id: number; text: string; icon?: string };
type Feedback = { toast: (text: string, icon?: string) => void; confirm: (c: Confirm) => Promise<boolean> };

const FeedbackCtx = createContext<Feedback>({ toast: () => {}, confirm: async () => false });
export const useFeedback = () => useContext(FeedbackCtx);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [ask, setAsk] = useState<(Confirm & { resolve: (v: boolean) => void }) | null>(null);
  const toast = useCallback((text: string, icon = 'check') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-1), { id, text, icon }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2400);
  }, []);
  const confirm = useCallback((c: Confirm) => new Promise<boolean>((resolve) => { haptic(8); setAsk({ ...c, resolve }); }), []);
  const close = (v: boolean) => { ask?.resolve(v); setAsk(null); };
  return (
    <FeedbackCtx.Provider value={{ toast, confirm }}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast-pill" role="status">
            {t.icon && <span className="toast-ic"><Icon name={t.icon} size={16} /></span>}{t.text}
          </div>
        ))}
      </div>
      {ask && (
        <div className="sheet-backdrop center" onClick={() => close(false)}>
          <div className="dialog" role="alertdialog" aria-modal="true" aria-label={ask.title} onClick={(e) => e.stopPropagation()}>
            <h2>{ask.title}</h2>
            {ask.body && <p>{ask.body}</p>}
            <div className="dialog-actions">
              <button className="btn ghost" onClick={() => close(false)}>{ask.cancel ?? 'Annulla'}</button>
              <button className={ask.danger ? 'btn danger-fill' : 'btn primary'} autoFocus onClick={() => close(true)}>{ask.ok}</button>
            </div>
          </div>
        </div>
      )}
    </FeedbackCtx.Provider>
  );
}

export function Chips<T extends string>({ options, value, onChange, counts, extra }: {
  options: T[]; value: T; onChange: (v: T) => void; counts?: Record<string, number>; extra?: ReactNode;
}) {
  return (
    <div className="chips" role="tablist">
      {options.map((o) => (
        <button key={o} role="tab" aria-selected={o === value} className={o === value ? 'chip on' : 'chip'} onClick={() => onChange(o)}>
          {o}{counts && counts[o] !== undefined && <span className="chip-n">{counts[o]}</span>}
        </button>
      ))}
      {extra}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

export const download = (blob: Blob, name: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
