import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Bottom sheet. Always dismissible three ways: the × button, Escape, and a tap
 * outside. Focus moves into the sheet when it opens and returns to whatever
 * opened it (e.g. “+ Log”) when it closes.
 */
export function Sheet({ children, onClose, label }: { children: ReactNode; onClose: () => void; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Focus the sheet itself (not a field) so phones don't pop the keyboard up.
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close.current();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div ref={ref} tabIndex={-1} className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={label}>
        <button type="button" className="sheet-x" aria-label="Close" onClick={onClose}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
        </button>
        {children}
      </div>
    </div>
  );
}

export function Chips<T extends string | number>({ options, value, onChange, label, disabled }: { options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; label?: string; disabled?: boolean }) {
  return (
    <div className="row wrap" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" disabled={disabled} role="radio" aria-checked={o.value === value} className={`chip ${o.value === value ? 'on' : ''}`} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function MultiChips<T extends string | number>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T[]; onChange: (v: T[]) => void }) {
  return (
    <div className="row wrap">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={String(o.value)} type="button" aria-pressed={on} className={`chip ${on ? 'on' : ''}`} onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Stepper({ value, onChange, step, min = 0, label }: { value: number | null; onChange: (v: number) => void; step: number; min?: number; label: string }) {
  return (
    <div className="stepper">
      <button type="button" aria-label={`Less ${label}`} onClick={() => onChange(Math.max(min, round((value ?? 0) - step)))}>−</button>
      <input className="num" inputMode="decimal" aria-label={label} value={value ?? ''} onChange={(e) => { const n = Number(e.target.value.replace(',', '.')); if (!Number.isNaN(n)) onChange(n); }} />
      <button type="button" aria-label={`More ${label}`} onClick={() => onChange(round((value ?? 0) + step))}>+</button>
    </div>
  );
}
const round = (n: number) => Math.round(n * 100) / 100;

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return <div className="error" role="alert">{error instanceof Error ? error.message : String(error)}</div>;
}

/** Re-renders every second while mounted. */
export function useNow(active = true): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export const humanize = (id: string) => id.replace(/_/g, ' ').replace(/\b\w/, (c) => c.toUpperCase());

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export function weekdayName(localDate: string) {
  const d = new Date(`${localDate}T12:00:00Z`);
  return d.toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' });
}
export function shortDate(localDate: string) {
  return new Date(`${localDate}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** Number box that keeps what you typed while you type it. */
export function NumBox({ id, value, onChange, unit, width = 96 }: { id: string; value: number | null; onChange: (v: number | null) => void; unit: string; width?: number }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  useEffect(() => {
    if (value === null && text !== '') return;
    if (value !== null && Number(text) !== value) setText(String(value));
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span className="numbox">
      <input id={id} inputMode="decimal" style={{ width }} value={text}
        onChange={(e) => { const t = e.target.value.replace(/[^\d.]/g, '').slice(0, 5); setText(t); onChange(t === '' || Number.isNaN(Number(t)) ? null : Number(t)); }} />
      <span className="muted">{unit}</span>
    </span>
  );
}

