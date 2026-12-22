import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { KEYS } from '../local.js';
import { ErrorNote, LoadFailed, OfflineNote, isOffline, shortDate } from '../ui.js';
import { BodySection } from './BodyLog.js';
import { fmtLoad, getUnits, loadUnit, setUnits as savePrefUnits, toShown, type Units } from '../units.js';
import { muscleName } from '../Art.js';
import type { Target } from '@reprhythm/contracts';

interface Item { id: string; localDate: string; status: string; oneTap: boolean; effort: string | null; title: string; setting: string; setCount: number; exercises: string[]; energy: { lowKcal: number; highKcal: number; minutes: number; basis: 'actual' | 'planned' } | null }
interface StrengthEx { exerciseId: string; name: string; sessions: { localDate: string; loadKg: number; reps: number; e1rm: number }[] }
interface WeekCoverage { weekStart: string | null; sessions: { done: number; planned: number; left: number }; muscles: { target: Target; done: number; planned: number; priority: boolean }[] }
interface Week { weekStart: string; planned: number; done: number; partial: number; skipped: number }

const STATUS: Record<string, string> = { completed: 'Done', partial: 'Partly done', skipped: 'Skipped', active: 'In progress' };

export function HistoryScreen() {
  const [items, setItems] = useState<Item[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [error, setError] = useState<unknown>(null);
  /** The first page failed: never show "Your history starts here" then (final UX audit H3). */
  const [failed, setFailed] = useState<unknown>(null);
  /** Showing the list saved on this phone after a failed load. */
  const [saved, setSaved] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [strength, setStrength] = useState<StrengthEx[]>([]);
  const [week, setWeek] = useState<WeekCoverage | null>(null);
  // null until the profile loads, so the body log never opens in the wrong units.
  const [units, setUnits] = useState<'metric' | 'imperial' | null>(null);

  const load = useCallback(async (before: string | null) => {
    try {
      const r = await api<{ items: Item[]; nextBefore: string | null }>('GET', `/me/history${before ? `?before=${before}` : ''}`);
      setItems((x) => (before ? [...x, ...r.items] : r.items));
      setNext(r.nextBefore);
      if (!before) {
        setFailed(null);
        setSaved(false);
        // The first page stays on the phone (wiped on sign-out) so History still shows offline.
        localStorage.setItem(KEYS.history, JSON.stringify(r.items));
      }
    } catch (e) {
      if (before) setError(e);
      else {
        setFailed(e);
        const cached = readSaved();
        if (cached) { setItems(cached); setNext(null); setSaved(true); }
      }
    } finally {
      setLoaded(true);
    }
  }, []);
  const loadAll = useCallback(async () => {
    api<{ weeks: Week[] }>('GET', '/me/consistency').then((r) => setWeeks(r.weeks)).catch(() => undefined);
    api<{ profile: { units?: 'metric' | 'imperial' } | null }>('GET', '/me/profile').then((r) => { const u = r.profile?.units ?? 'metric'; savePrefUnits(u); setUnits(u); }).catch(() => undefined);
    api<{ exercises: StrengthEx[] }>('GET', '/me/strength').then((r) => setStrength(r.exercises)).catch(() => undefined);
    api<WeekCoverage>('GET', '/me/week').then(setWeek).catch(() => undefined);
    await load(null);
  }, [load]);
  const retry = async () => {
    setRetrying(true);
    await loadAll();
    setRetrying(false);
  };
  useEffect(() => {
    void loadAll();
  }, [loadAll]);
  // Back online after a failed load: try again by itself.
  useEffect(() => {
    if (!failed) return;
    const onOnline = () => void loadAll();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [failed, loadAll]);

  // Only chart weeks from the first one with any record, and only once there are two or more such weeks.
  const firstActive = weeks.findLastIndex((w) => w.done + w.partial + w.skipped > 0);
  const shownWeeks = firstActive >= 0 ? weeks.slice(0, firstActive + 1) : [];
  const credited = shownWeeks.reduce((n, w) => n + w.done + w.partial, 0);
  const showChart = shownWeeks.length >= 2 && credited >= 2;
  // Empty only after a successful empty answer: a failed load is not "no history".
  const empty = loaded && !failed && items.length === 0;

  return (
    <div>
      <h1 style={{ marginTop: 4 }}>History</h1>
      {!loaded && <p className="muted loading" role="status" aria-busy="true">Loading your history…</p>}
      {!!failed && !saved && <LoadFailed what="your history" error={failed} busy={retrying} onRetry={() => void retry()} offlineText="Your workouts show here once you’re back online." />}
      {!!failed && saved && (isOffline(failed) ? <OfflineNote /> : (
        <p className="offline-note" role="status">
          <span aria-hidden="true">●</span> Couldn’t refresh · showing your saved copy
          <button className="link" disabled={retrying} onClick={() => void retry()}>{retrying ? 'Trying…' : 'Try again'}</button>
        </p>
      ))}
      {empty && (
        <div className="tile lilac empty-state">
          <svg viewBox="0 0 120 64" aria-hidden="true" className="empty-art">
            {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={6 + i * 23} y={58 - (i + 1) * 10} width="16" height={(i + 1) * 10} rx="5" fill={i === 4 ? 'var(--plum)' : 'rgba(91,42,99,.18)'} />)}
          </svg>
          <h2>Your history starts here</h2>
          <p className="muted">Finish your first workout and it shows up here. After a couple of weeks you’ll see your consistency and strength trends.</p>
        </div>
      )}
      {week && week.muscles.length > 0 && !empty && <ThisWeek week={week} />}
      {showChart && (
        <div className="tile lilac">
          <div className="k">Consistency</div>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, marginTop: 10 }}>
            {[...shownWeeks].reverse().map((w, n, all) => {
              const pct = w.planned ? Math.min(1, (w.done + w.partial * 0.5) / w.planned) : 0;
              return (
                <div key={w.weekStart} style={{ flex: 1, textAlign: 'center' }} aria-label={`${w.done} of ${w.planned} workouts`}>
                  <div style={{ height: 70, background: 'rgba(255,255,255,.7)', borderRadius: 10, display: 'flex', alignItems: 'flex-end', overflow: 'hidden' }}>
                    <div style={{ height: `${Math.max(pct * 100, w.done ? 8 : 0)}%`, width: '100%', background: 'var(--plum)', borderRadius: 10 }} />
                  </div>
                  <div className="small" style={{ fontWeight: 700, marginTop: 4 }}>{w.done}/{w.planned}</div>
                  <div className="muted small">{n === all.length - 1 ? 'This wk' : `${all.length - 1 - n}w ago`}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {strength.length > 0 && (
        <>
          <h2 style={{ margin: '18px 0 8px' }}>Strength</h2>
          <div className="bento2" style={{ marginTop: 0 }}>
            {strength.slice(0, 6).map((x) => <StrengthTile key={x.exerciseId} ex={x} units={units ?? getUnits()} />)}
          </div>
        </>
      )}
      <FixDays onChanged={() => { void load(null); api<WeekCoverage>('GET', '/me/week').then(setWeek).catch(() => undefined); }} />
      <BodySection units={units} />
      {items.length > 0 && <h2 style={{ margin: '18px 0 8px' }}>Workouts</h2>}
      <ul className="plain">
        {items.map((i) => (
          <li key={i.id} className="tile white" style={{ marginBottom: 8 }}>
            <div className="spread"><b>{i.title}</b><span className="pill">{STATUS[i.status] ?? i.status}</span></div>
            <div className="muted small">
              {shortDate(i.localDate)} · {i.setting === 'gym' ? 'Gym' : 'Home'} · {i.setCount ? `${i.setCount} ${i.setCount === 1 ? "set" : "sets"}` : i.oneTap ? 'marked done' : 'no sets logged'}
              {i.effort ? ` · felt ${i.effort.replace('_', ' ')}` : ''}
            </div>
            {i.setCount > 0 && <div className="muted small">{i.exercises.join(', ')}</div>}
            {i.energy && <div className="muted small" title="Estimate from body weight and time. Not added to your calorie target.">≈ {i.energy.lowKcal}–{i.energy.highKcal} kcal · {i.energy.basis === 'actual' ? `estimate, ${i.energy.minutes} min start to finish` : 'estimate for the exercises you logged'}</div>}
          </li>
        ))}
      </ul>
      {next && <button className="full" onClick={() => void load(next)}>Load more</button>}
      <ErrorNote error={error} />
    </div>
  );
}

function readSaved(): Item[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEYS.history) ?? 'null') as unknown;
    return Array.isArray(v) ? (v as Item[]) : null;
  } catch {
    return null;
  }
}

/** Best set per session for one exercise, with a small trend line. */
function StrengthTile({ ex, units: u }: { ex: StrengthEx; units: Units }) {
  const pts = ex.sessions.map((s) => s.e1rm);
  const first = ex.sessions[0]!;
  const last = ex.sessions.at(-1)!;
  const lo = Math.min(...pts);
  const hi = Math.max(...pts);
  const W = 120;
  const H = 34;
  const xy = pts.map((p, i) => `${pts.length === 1 ? W / 2 : (i / (pts.length - 1)) * W},${hi === lo ? H / 2 : H - ((p - lo) / (hi - lo)) * H}`).join(' ');
  const change = Math.round((last.e1rm - first.e1rm) * 10) / 10;
  return (
    <div className="tile sage" aria-label={`${ex.name}: best set ${fmtLoad(last.loadKg, u)} for ${last.reps}`}>
      <div className="k" style={{ textTransform: 'none', letterSpacing: 0, fontSize: '.85rem' }}>{ex.name}</div>
      <div className="v" style={{ fontSize: '1.4rem' }}>{toShown(last.loadKg, u)}<span style={{ fontSize: '.85rem' }}> {loadUnit(u)} × {last.reps}</span></div>
      <svg viewBox={`-4 -4 ${W + 8} ${H + 8}`} width="100%" height="38" aria-hidden="true" style={{ display: 'block', margin: '4px 0' }}>
        {pts.length > 1 ? <polyline points={xy} fill="none" stroke="var(--plum)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /> : <circle cx={W / 2} cy={H / 2} r="4" fill="var(--plum)" />}
      </svg>
      <div className="s">{ex.sessions.length < 2 ? 'first session logged' : change > 0 ? `+${fmtLoad(change, u)} est. max since ${shortDate(first.localDate)}` : change < 0 ? `−${fmtLoad(-change, u)} est. max since ${shortDate(first.localDate)}` : 'holding steady'}</div>
    </div>
  );
}

/**
 * This week so far: working sets per main muscle against the plan's weekly sets. A missed day is not
 * owed: the next session continues the plan, so nothing doubles up.
 */
function ThisWeek({ week }: { week: WeekCoverage }) {
  const { done, planned, left } = week.sessions;
  return (
    <section className="tile white week-cov" aria-label="This week">
      <div className="spread"><div className="k">This week</div><span className="pill">{done} of {planned} sessions</span></div>
      <ul className="week-list">
        {week.muscles.map((m) => {
          const pct = m.planned ? Math.min(1, m.done / m.planned) : 1;
          return (
            <li key={m.target} aria-label={`${muscleName(m.target)}: ${m.done} of ${m.planned} sets`}>
              <span className="name">{muscleName(m.target)}{m.priority && <small className="muted"> · priority</small>}</span>
              <span className="bar" aria-hidden="true"><span style={{ width: `${Math.round(pct * 100)}%` }} /></span>
              <b>{m.done}/{m.planned}</b>
            </li>
          );
        })}
      </ul>
      <p className="muted small" style={{ margin: '8px 0 0' }}>
        {left > 0 ? `${left} ${left === 1 ? 'session' : 'sessions'} left this week. ` : ''}Missed a day? Your next session picks up where you left off; nothing doubles up.
      </p>
    </section>
  );
}

type FixDay = { localDate: string; status: 'completed' | 'partial' | 'skipped' | null; revision: number };

/**
 * Past days still open to correction (the last 7): training days with nothing recorded, and days
 * marked done or skipped without logged sets. Nothing here asks Claude.
 */
function FixDays({ onChanged }: { onChanged: () => void }) {
  const [days, setDays] = useState<FixDay[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const load = () => api<{ days: FixDay[] }>('GET', '/me/corrections').then((r) => setDays(r.days)).catch(() => undefined);
  useEffect(() => { void load(); }, []);
  if (!days.length) return null;
  const record = async (d: FixDay, status: 'completed' | 'skipped') => {
    setBusy(true);
    setError(null);
    try {
      await api('POST', `/me/days/${d.localDate}/record`, { status, expectedRevision: d.revision });
      await load();
      onChanged();
    } catch (e) {
      setError(e);
      void load();
    } finally {
      setBusy(false);
    }
  };
  const open = days.filter((d) => d.status === null).length;
  return (
    <details className="why-more fix-days">
      <summary><b>Fix a past day</b><span className="muted small">{open ? `${open} not recorded` : 'Last 7 days'}</span></summary>
      <ul className="plain">
        {days.map((d) => (
          <li key={d.localDate} className="spread">
            <span>{shortDate(d.localDate)} <span className="muted small">· {d.status === null ? 'not recorded' : STATUS[d.status]}</span></span>
            <span className="row">
              {d.status !== 'completed' && <button disabled={busy} onClick={() => void record(d, 'completed')}>Done</button>}
              {d.status !== 'skipped' && <button className="ghost" disabled={busy} onClick={() => void record(d, 'skipped')}>Skipped</button>}
            </span>
          </li>
        ))}
      </ul>
      <ErrorNote error={error} />
    </details>
  );
}
