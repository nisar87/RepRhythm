import { useEffect, useState, type ReactNode } from 'react';

export function Sheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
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

