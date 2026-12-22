import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Sheets currently open, oldest first. */
const openSheets: HTMLElement[] = [];

/**
 * Bottom sheet. Always dismissible three ways: the × button, Escape, and a tap
 * outside. Focus moves into the sheet when it opens, Tab stays inside it while
 * open, and focus returns to whatever opened it (e.g. “+ Log”) when it closes.
 */
export function Sheet({ children, onClose, label }: { children: ReactNode; onClose: () => void; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // A dialog needs a name: without a `label`, it is named by its first heading (final UX audit H7).
  const titleId = `${useId()}-title`;
  useLayoutEffect(() => {
    const sheet = ref.current;
    if (!sheet || label) return;
    const h = sheet.querySelector('h1, h2, h3');
    if (!h) { sheet.removeAttribute('aria-labelledby'); return; }
    if (!h.id) h.id = titleId;
    sheet.setAttribute('aria-labelledby', h.id);
  });
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Focus the sheet itself (not a field) so phones don't pop the keyboard up.
    ref.current?.focus({ preventScroll: true });
    const self = ref.current;
    if (self) openSheets.push(self);
    // Only the topmost sheet reacts when one sheet opens another.
    const onTop = () => openSheets[openSheets.length - 1] === self;
    const onKey = (e: KeyboardEvent) => {
      if (!onTop()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close.current();
        return;
      }
      // Keep Tab inside the sheet while it is open.
      const sheet = ref.current;
      if (e.key !== 'Tab' || !sheet) return;
      const items = focusables(sheet);
      if (!items.length) {
        e.preventDefault();
        sheet.focus();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      const inside = active instanceof Node && sheet.contains(active);
      if (e.shiftKey && (!inside || active === first || active === sheet)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (!inside || active === last)) {
        e.preventDefault();
        first.focus();
      }
    };
    // Focus that escapes some other way (e.g. a click on the page behind) is pulled back.
    const onFocusIn = (e: FocusEvent) => {
      if (!onTop()) return;
      const sheet = ref.current;
      if (sheet && e.target instanceof Node && !sheet.contains(e.target)) sheet.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocusIn);
      const at = self ? openSheets.lastIndexOf(self) : -1;
      if (at >= 0) openSheets.splice(at, 1);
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

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
export const focusables = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest('[hidden], [inert]') && el.getAttribute('aria-hidden') !== 'true');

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
      <input className={`num${String(value ?? '').length > 3 ? ' long' : ''}`} inputMode="decimal" aria-label={label} value={value ?? ''} onChange={(e) => { const n = Number(e.target.value.replace(',', '.')); if (!Number.isNaN(n)) onChange(n); }} />
      <button type="button" aria-label={`More ${label}`} onClick={() => onChange(round((value ?? 0) + step))}>+</button>
    </div>
  );
}
const round = (n: number) => Math.round(n * 100) / 100;

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  // Offline is a state, not a fault: a quiet note, not an alert.
  if (isOffline(error)) return <OfflineNote text={(error as Error).message} />;
  return <div className="error" role="alert">{error instanceof Error ? error.message : String(error)}</div>;
}

export const isOffline = (error: unknown) => typeof error === 'object' && error !== null && (error as { code?: string }).code === 'offline';

/**
 * A screen's data couldn't load: a friendly line in context and a way to try again, never a false
 * empty state or the server's raw message (final UX audit H3).
 */
export function LoadFailed({ what, error, onRetry, busy = false, offlineText }: { what: string; error: unknown; onRetry: () => void; busy?: boolean; offlineText?: string }) {
  const offline = isOffline(error);
  return (
    <div className="tile white load-failed" role="status">
      <p style={{ margin: 0 }}>
        <b>{offline ? 'You’re offline.' : `Couldn’t load ${what}.`}</b>{' '}
        {offline ? offlineText ?? `This shows once you’re back online.` : 'This is usually brief. Please try again.'}
      </p>
      <button style={{ marginTop: 10 }} disabled={busy} onClick={onRetry}>{busy ? 'Trying…' : 'Try again'}</button>
    </div>
  );
}

export function OfflineNote({ text = 'Offline · showing your saved copy' }: { text?: string }) {
  return <p className="offline-note" role="status"><span aria-hidden="true">●</span> {text}</p>;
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
export function NumBox({ id, value, onChange, unit, width = 96, label }: { id: string; value: number | null; onChange: (v: number | null) => void; unit: string; width?: number; /** Accessible name when no <label htmlFor> points at this box. */ label?: string }) {
  const [text, setText] = useState(value === null ? '' : String(value));
  useEffect(() => {
    if (value === null && text !== '') return;
    if (value !== null && Number(text) !== value) setText(String(value));
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span className="numbox">
      <input id={id} inputMode="decimal" aria-label={label} style={{ width }} value={text}
        onChange={(e) => { const t = e.target.value.replace(/[^\d.]/g, '').slice(0, 5); setText(t); onChange(t === '' || Number.isNaN(Number(t)) ? null : Number(t)); }} />
      <span className="muted" aria-hidden={label ? true : undefined}>{unit}</span>
    </span>
  );
}

