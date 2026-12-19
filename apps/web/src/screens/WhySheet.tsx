import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { ErrorNote, Sheet } from '../ui.js';

interface Line { kind: string; title: string; detail: string }
interface Cov { key: string; label: string; sets: number; balanced: number; sessions: number; priority: boolean }
interface Why { venue: 'gym' | 'home'; lines: Line[]; coverage: Cov[]; minutes: { min: number; max: number; cap: number }; sessions: { title: string; minutes: number; exercises: number; sets: number }[] }

/** Small line icons, one per kind of reason. */
function Icon({ kind }: { kind: string }) {
  const p: Record<string, string> = {
    schedule: 'M5 6h14v13H5zM5 10h14M9 4v4M15 4v4',
    goal: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8',
    priority: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
    coverage: 'M4 18h16M6 18V9M10 18V6M14 18v-8M18 18v-5',
    consistency: 'M4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5M18 3v4h-4M6 21v-4h4',
    restriction: 'M12 3l8 4v5c0 5-3.5 8-8 9c-4.5-1-8-4-8-9V7z',
    equipment: 'M3 10v4M6 8v8M18 8v8M21 10v4M6 12h12',
    time: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 8v4l3 2',
    today: 'M4 12h10M10 6l6 6-6 6M20 5v14',
  };
  return <svg className="why-icon" viewBox="0 0 24 24" aria-hidden><path d={p[kind] ?? p.goal} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

export function WhySheet({ setting, today, onClose }: { setting: 'gym' | 'home'; today: string[]; onClose: () => void }) {
  const [why, setWhy] = useState<Why | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    api<Why>('GET', `/me/plan/why?setting=${setting}`).then(setWhy).catch(setError);
  }, [setting]);
  const max = why ? Math.max(...why.coverage.map((c) => Math.max(c.sets, c.balanced)), 1) : 1;
  return (
    <Sheet onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>Why this plan?</h2>
      <ErrorNote error={error} />
      {!why && !error && <p className="muted">Loading…</p>}
      {why && (
        <>
          {today.length > 0 && (
            <div className="why-line today">
              <Icon kind="today" />
              <div><b>Today</b><span className="muted small">{today.join(' ')}</span></div>
            </div>
          )}
          {why.lines.map((l) => (
            <div key={l.kind + l.title} className={`why-line ${l.kind}`}>
              <Icon kind={l.kind} />
              <div><b>{l.title}</b><span className="muted small">{l.detail}</span></div>
            </div>
          ))}
          <h3 className="why-h">Weekly sets per muscle</h3>
          <div className="cov" role="list">
            {why.coverage.map((c) => (
              <div key={c.key} className={`cov-row ${c.priority ? 'prio' : ''}`} role="listitem" aria-label={`${c.label}: ${c.sets} sets a week over ${c.sessions} sessions${c.priority ? `, ${c.balanced} in a balanced week` : ''}`}>
                <span className="cov-label">{c.label}</span>
                <span className="cov-track">
                  <span className="cov-bar" style={{ width: `${(c.sets / max) * 100}%` }} />
                  {c.balanced !== c.sets && <span className="cov-base" style={{ left: `${(c.balanced / max) * 100}%` }} title="Balanced week" />}
                </span>
                <span className="cov-n">{c.sets}<small>×{c.sessions}</small></span>
              </div>
            ))}
          </div>
          <p className="muted small" style={{ marginTop: 6 }}>Sets a week × sessions. {why.coverage.some((c) => c.priority) ? 'The thin line marks a balanced week.' : ''}</p>
          <h3 className="why-h">Your week</h3>
          <div className="week-strip">
            {why.sessions.map((s, i) => (
              <div key={i} className="week-day">
                <span className="wd-bar" style={{ height: Math.round(Math.min(1, s.minutes / why.minutes.cap) * 60) }} />
                <b>{s.title}</b>
                <span className="muted small">{s.minutes} min</span>
              </div>
            ))}
          </div>
        </>
      )}
      <button className="ghost full" style={{ marginTop: 10 }} onClick={onClose}>Close</button>
    </Sheet>
  );
}
