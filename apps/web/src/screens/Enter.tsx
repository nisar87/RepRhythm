import { useState } from 'react';
import { formatAccountNumber, normalizeAccountNumber } from '@reprhythm/contracts';
import { api } from '../api.js';
import { ErrorNote } from '../ui.js';

/**
 * Links opened from chat and social apps (WhatsApp, Instagram, Facebook, …) load in the app's own
 * browser, which often forgets the sign-in when it closes. Said once on the sign-in screen.
 */
export function inAppBrowser(ua = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Snapchat|TikTok|musical_ly|Line\/|LinkedInApp|Twitter|; wv\)/i.test(ua);
}

export function EnterNumber({ onEntered }: { onEntered: (token: string, accountRef: string, number: string) => void }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const digits = value.replace(/\D/g, '');
  const [deleted] = useState(() => { const d = sessionStorage.getItem('rr.deleted') === '1'; sessionStorage.removeItem('rr.deleted'); return d; });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ token: string; accountRef: string }>('POST', '/auth/enter', { number: digits });
      // Ask the browser to keep this site's storage (and the sign-in) when the phone tidies up space.
      void navigator.storage?.persist?.().catch(() => undefined);
      onEntered(res.token, res.accountRef, digits);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <h1>RepRhythm</h1>
      {deleted && <p className="note-soft" role="status">Your account and its data were deleted.</p>}
      <p className="muted">Enter your 6-digit RepRhythm number. You only need to do this once on each phone.</p>
      {inAppBrowser() && (
        <p className="note-soft" role="note">
          This page is open inside another app, which may forget your sign-in. Open it in Chrome or Safari instead (menu ⋮ or the share button → Open in browser), then add it to your home screen.
        </p>
      )}
      <label htmlFor="num">Your number</label>
      <input
        id="num"
        className="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="000 000"
        value={value}
        onChange={(e) => setValue(formatAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 6)))}
        onPaste={(e) => {
          const n = normalizeAccountNumber(e.clipboardData.getData('text'));
          if (n) {
            e.preventDefault();
            setValue(formatAccountNumber(n));
          }
        }}
      />
            <ErrorNote error={error} />
      <button className="primary" disabled={digits.length !== 6 || busy}>{busy ? 'Checking…' : 'Continue'}</button>
      {!deleted && <p className="muted small" style={{ marginTop: 24 }}>Keep your number private, like a password. If you lose it, ask the person who gave it to you for a new one — your history stays.</p>}
    </form>
  );
}

export function NameStep({ onDone }: { onDone: (name: string) => void }) {
  const [name, setName] = useState('');
  const [error, setError] = useState<unknown>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await api<{ preferredName: string }>('POST', '/me/name', { preferredName: name.trim() });
      onDone(r.preferredName);
    } catch (err) {
      setError(err);
    }
  };
  return (
    <form onSubmit={submit}>
      <h1>Welcome</h1>
      <label htmlFor="pname">What should we call you?</label>
      <input id="pname" autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
      <ErrorNote error={error} />
      <div style={{ marginTop: 16 }}>
        <button className="primary" disabled={!name.trim()}>Continue</button>
      </div>
    </form>
  );
}
