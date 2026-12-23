import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { ErrorNote, shortDate } from '../ui.js';

/** Settings → AI assistants (D-45): connect Claude or ChatGPT, see what they changed, undo. */
type AiState = {
  enabled: boolean;
  connectorUrl: string;
  connections: { id: string; name: string; connectedAt: string; lastUsedAt: string | null }[];
  changes: { id: string; by: string; summary: string; at: string; undone: boolean }[];
};

const STEPS: { app: string; steps: string }[] = [
  { app: 'Claude', steps: 'Settings → Connectors → Add custom connector → paste the link → Connect' },
  { app: 'ChatGPT', steps: 'Settings → Apps & Connectors → Advanced: Developer mode on → Create → paste the link → OAuth' },
];

export function AiAssistants() {
  const [s, setS] = useState<AiState | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const load = useCallback(() => api<AiState>('GET', '/me/ai').then(setS).catch(setError), []);
  useEffect(() => { void load(); }, [load]);
  const act = async (f: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try { await f(); await load(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  if (!s) return error ? <div className="card"><b>AI assistants</b><ErrorNote error={error} /></div> : null;
  const toggle = (on: boolean) => {
    if (!on && s.connections.length && !window.confirm('Turn off? Every connected AI app is disconnected.')) return;
    setS({ ...s, enabled: on });
    void act(() => api('PUT', '/me/ai', { enabled: on }));
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(s.connectorUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the link is shown to copy by hand */ }
  };
  return (
    <div className="card ai-card">
      <div className="check" style={{ marginTop: 0 }}>
        <input type="checkbox" id="ai-on" checked={s.enabled} disabled={busy} onChange={(e) => toggle(e.target.checked)} />
        <label htmlFor="ai-on" style={{ margin: 0, color: 'inherit' }}><b>AI assistants</b><br /><span className="muted small">Talk about your training in Claude or ChatGPT and let it adjust your plan. The app checks every change.</span></label>
      </div>
      {s.enabled && (
        <>
          <div className="ai-link">
            <code>{s.connectorUrl}</code>
            <button onClick={() => void copy()}>{copied ? 'Copied' : 'Copy link'}</button>
          </div>
          <ol className="ai-steps">
            {STEPS.map((x) => <li key={x.app}><b>{x.app}</b><span>{x.steps}</span></li>)}
            <li><b>Then</b><span>enter your 6-digit number and tap Allow</span></li>
          </ol>
          {s.connections.length > 0 && (
            <>
              <div className="ai-h">Connected</div>
              <ul className="plain">
                {s.connections.map((c) => (
                  <li key={c.id} className="spread">
                    <span>{c.name} <span className="muted small">· {c.lastUsedAt ? `used ${shortDate(c.lastUsedAt.slice(0, 10))}` : `since ${shortDate(c.connectedAt.slice(0, 10))}`}</span></span>
                    <button disabled={busy} onClick={() => void act(() => api('DELETE', `/me/ai/connections/${c.id}`))}>Disconnect</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {s.changes.length > 0 && (
        <>
          <div className="ai-h">Changes made by AI</div>
          <ul className="plain ai-changes">
            {s.changes.map((c) => (
              <li key={c.id} className="spread">
                <span className={c.undone ? 'undone' : ''}>{c.summary} <span className="muted small">· {c.by} · {shortDate(c.at.slice(0, 10))}</span></span>
                {c.undone ? <span className="muted small">Undone</span> : <button disabled={busy} onClick={() => void act(() => api('POST', `/me/ai/changes/${c.id}/undo`, {}))}>Undo</button>}
              </li>
            ))}
          </ul>
        </>
      )}
      <ErrorNote error={error} />
    </div>
  );
}
