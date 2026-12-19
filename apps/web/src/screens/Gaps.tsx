import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { ErrorNote, humanize } from '../ui.js';

interface Gap {
  key: string;
  scenario: { setting: string; kit: string[]; role: string; pattern: string; target: string; timeBand: string; experience: string; cause: string; outcome: string };
  count: number;
  state: string;
  lastSeen: string;
}
const NEXT: Record<string, { state: string; label: string }[]> = {
  open: [{ state: 'queued', label: 'Queue for drafts' }, { state: 'snoozed', label: 'Snooze' }, { state: 'rejected', label: 'Not a gap' }],
  queued: [{ state: 'open', label: 'Unqueue' }],
  draft_created: [{ state: 'reviewed', label: 'Drafts reviewed' }],
  reviewed: [{ state: 'resolved', label: 'Published' }],
};
const CAUSE: Record<string, string> = { equipment: 'kit', setting: 'place', restriction: 'a limit', review: 'awaiting review', other: 'other' };

/**
 * Runtime coverage gaps (spec §5): generalized scenarios where a planned movement
 * had no eligible exercise. Queued gaps feed the offline draft batch
 * (tools/catalog draft-gaps --runtime); nothing becomes prescribable until reviewed.
 */
export function GapsPanel() {
  const [data, setData] = useState<{ counts: Record<string, number>; items: Gap[] } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = () => api<{ counts: Record<string, number>; items: Gap[] }>('GET', '/review/gaps').then(setData).catch(setError);
  useEffect(() => { void load(); }, []);
  const move = (key: string, state: string) => api('POST', '/review/gaps/state', { key, state }).then(load).catch(setError);
  const open = data?.counts.open ?? 0;
  return (
    <details className="card" style={{ margin: '10px 0' }}>
      <summary><b>Missing coverage</b> <span className="muted small">{data ? `${open} open · ${data.counts.queued ?? 0} queued` : '…'}</span></summary>
      <p className="muted small">Movements the app couldn’t fill for someone’s kit, place or limits. No personal details are stored: only the kind of kit, place, movement and muscle.</p>
      {data?.items.length === 0 && <p className="muted small">Nothing missing right now.</p>}
      <ul className="plain">
        {data?.items.map((g) => (
          <li key={g.key} className="tile white" style={{ marginBottom: 8 }}>
            <div className="spread"><b>{humanize(g.scenario.pattern)} · {humanize(g.scenario.target)}</b><span className="pill">{humanize(g.state)}</span></div>
            <div className="muted small">{g.scenario.setting === 'gym' ? 'Gym' : 'Home'} with {g.scenario.kit.map(humanize).join(', ')} · {g.scenario.role} · {g.scenario.timeBand} min · cause: {CAUSE[g.scenario.cause] ?? g.scenario.cause}</div>
            <div className="muted small">Seen {g.count}× · last {g.lastSeen.slice(0, 10)} · {g.scenario.outcome === 'lost' ? 'work was lost' : g.scenario.outcome === 'stand_in' ? 'lighter stand-in used' : 'sets moved elsewhere'}</div>
            <div className="row wrap" style={{ marginTop: 6 }}>
              {(NEXT[g.state] ?? []).map((n) => <button key={n.state} className="small" onClick={() => void move(g.key, n.state)}>{n.label}</button>)}
            </div>
          </li>
        ))}
      </ul>
      <ErrorNote error={error} />
    </details>
  );
}
