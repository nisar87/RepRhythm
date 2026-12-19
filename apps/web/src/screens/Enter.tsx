import { useState } from 'react';
import { formatAccountNumber, normalizeAccountNumber } from '@reprhythm/contracts';
import { api } from '../api.js';
import { ErrorNote } from '../ui.js';

export function EnterNumber({ onEntered }: { onEntered: (token: string) => void }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const digits = value.replace(/\D/g, '');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ token: string }>('POST', '/auth/enter', { number: digits });
      onEntered(res.token);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <h1>RepRhythm</h1>
      <p className="muted">Enter your RepRhythm number. You only need to do this once on each phone.</p>
      <label htmlFor="num">Your number</label>
      <input
        id="num"
        className="code"
        inputMode="numeric"
        autoComplete="off"
        placeholder="0000 0000 0000 0000 0000"
        value={value}
        onChange={(e) => {
          const d = e.target.value.replace(/\D/g, '').slice(0, 20);
          setValue(d.replace(/(\d{4})(?=\d)/g, '$1 '));
        }}
        onPaste={(e) => {
          const n = normalizeAccountNumber(e.clipboardData.getData('text'));
          if (n) {
            e.preventDefault();
            setValue(formatAccountNumber(n));
          }
        }}
      />
      <p className="muted small">{digits.length}/20 digits</p>
      <ErrorNote error={error} />
      <button className="primary" disabled={digits.length !== 20 || busy}>{busy ? 'Checking…' : 'Continue'}</button>
      <p className="muted small" style={{ marginTop: 24 }}>Keep your number private, like a password. If you lose it, ask the person who gave it to you for a new one — your history stays.</p>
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
      <p className="muted">What should we call you?</p>
      <input autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
      <ErrorNote error={error} />
      <div style={{ marginTop: 16 }}>
        <button className="primary" disabled={!name.trim()}>Continue</button>
      </div>
    </form>
  );
}
