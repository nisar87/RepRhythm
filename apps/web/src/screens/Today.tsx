import { useCallback, useEffect, useState } from 'react';
import type { TodayView } from '@reprhythm/contracts';
import { greeting } from '@reprhythm/planning';
import { api, getToday } from '../api.js';
import { Chips, ErrorNote, shortDate, weekdayName } from '../ui.js';
import { Player } from './Player.js';

export function TodayScreen({ onWorkoutChange }: { onWorkoutChange: (inWorkout: boolean) => void }) {
  const [view, setView] = useState<TodayView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [adapting, setAdapting] = useState(false);

  const load = useCallback(async () => {
    try {
      setView(await getToday());
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, []);

  useEffect(() => {
    void load();
    const onVis = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [load]);

  useEffect(() => onWorkoutChange(playing), [playing, onWorkoutChange]);

  const act = async (fn: () => Promise<TodayView | unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (r && typeof r === 'object' && 'state' in r) setView(r as TodayView);
      else await load();
    } catch (e) {
      setError(e);
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (!view) return error ? <ErrorNote error={error} /> : <p className="muted">Loading…</p>;

  const w = view.workout;
  if (playing && w && view.state === 'active') {
    return <Player view={view} onView={setView} onExit={() => { setPlaying(false); void load(); }} />;
  }

  const hello = greeting(view.preferredName, new Date().getHours());
  const date = view.localDate;

  const start = () =>
    act(async () => {
      await api('POST', `/me/days/${date}/start`, {});
      const v = await getToday();
      setView(v);
      if (v.state === 'active') setPlaying(true);
      return v;
    });

  return (
    <div>
      <p className="greeting">{hello}</p>

      {view.reconciliation && (
        <div className="card">
          <p style={{ marginTop: 0 }}>Did you do <b>{view.reconciliation.title}</b> on {shortDate(view.reconciliation.localDate)}?</p>
          <div className="row wrap">
            <button disabled={busy} onClick={() => act(() => api('POST', `/me/days/${view.reconciliation!.localDate}/record`, { status: 'completed' }))}>Yes, I did it</button>
            <button disabled={busy} onClick={() => act(() => api('POST', `/me/days/${view.reconciliation!.localDate}/record`, { status: 'skipped' }))}>No, skipped</button>
          </div>
          <p className="muted small">“Yes” counts toward consistency. Progress uses sets you log.</p>
        </div>
      )}

      {view.state === 'workout' && w && (
        <>
          <h1>{w.title}</h1>
          <p className="muted" style={{ marginTop: 0 }}>
            {w.setting === 'gym' ? 'Gym' : 'Home'} · about {w.estimatedMinutes} min{view.program ? ` · week ${view.program.week} of ${view.program.blockWeeks}` : ''}
          </p>
          <button className="primary" disabled={busy} onClick={start}>Start workout</button>
          <div className="card">
            <ul className="plain">
              {w.items.map((i) => (
                <li key={i.key} className="spread">
                  <span>{i.name}{i.substitutedFrom && <span className="pill" style={{ marginLeft: 6 }}>swapped</span>}</span>
                  <span className="muted small">{i.sets} × {i.durationSeconds ? `${i.durationSeconds}s` : `${i.repsMin}–${i.repsMax}`}</span>
                </li>
              ))}
            </ul>
            {w.droppedItems.length > 0 && <p className="muted small">Left out today: {w.droppedItems.map((d) => d.name).join(', ')}</p>}
            {w.explanation.map((e, n) => <p key={n} className="muted small">{e}</p>)}
          </div>
          {!adapting ? (
            <button className="ghost full" onClick={() => setAdapting(true)}>Change today (place, time, energy)</button>
          ) : (
            <Adapt view={view} busy={busy} onClose={() => setAdapting(false)} act={act} />
          )}
        </>
      )}

      {view.state === 'active' && w && (
        <>
          <h1>{w.title}</h1>
          <p className="muted">In progress · {w.sets.length} sets logged</p>
          <button className="primary" onClick={() => setPlaying(true)}>Continue workout</button>
        </>
      )}

      {view.state === 'done' && w && (
        <>
          <h1>Done for today ✓</h1>
          <div className="card">
            <p style={{ marginTop: 0 }}><b>{w.title}</b> · {w.sets.length} sets logged{w.oneTap && w.sets.length === 0 ? ' (marked done)' : ''}</p>
            {view.nextTraining && <p className="muted">Next: {view.nextTraining.title} on {weekdayName(view.nextTraining.localDate)}.</p>}
          </div>
        </>
      )}

      {view.state === 'rest' && (
        <>
          <h1>Rest day</h1>
          <p className="muted">Recovery is part of the plan.{view.nextTraining ? ` Next: ${view.nextTraining.title} on ${weekdayName(view.nextTraining.localDate)}.` : ''}</p>
          {!w && <button className="full" disabled={busy} onClick={() => act(() => api('POST', `/me/days/${date}/adapt`, { trainAnyway: true, expectedRevision: 0 }))}>Train anyway</button>}
        </>
      )}

      {view.state === 'preparing_program' && <p>Preparing your plan…</p>}

      {view.program?.source === 'template' && view.state !== 'done' && (
        <p className="muted small">You’re on a starter plan built from your answers. A personalised plan replaces it when ready.</p>
      )}
      <ErrorNote error={error} />
    </div>
  );
}

function Adapt({ view, busy, onClose, act }: { view: TodayView; busy: boolean; onClose: () => void; act: (fn: () => Promise<unknown>) => Promise<void> }) {
  const w = view.workout!;
  const adapt = (body: Record<string, unknown>) => act(() => api('POST', `/me/days/${view.localDate}/adapt`, { ...body, expectedRevision: w.revision }));
  return (
    <div className="card">
      <div className="spread"><h3 style={{ margin: 0 }}>Change today{busy ? <span className="muted small"> · updating…</span> : null}</h3><button className="ghost" onClick={onClose}>Done</button></div>
      <label>Where</label>
      <Chips disabled={busy} value={w.setting} onChange={(setting) => adapt({ setting })} options={[{ value: 'gym', label: 'Gym' }, { value: 'home', label: 'Home' }]} />
      <label>Time available</label>
      <Chips disabled={busy} value={w.minutesCap ?? 0} onChange={(m) => adapt({ minutesCap: m === 0 ? null : m })} options={[{ value: 20, label: '20 min' }, { value: 30, label: '30 min' }, { value: 45, label: '45 min' }, { value: 0, label: 'Full' }]} />
      <label>Energy</label>
      <Chips value={w.explanation.some((e) => /lighter/i.test(e)) ? 'lighter' : 'normal'} disabled={busy} onChange={(readiness) => adapt({ readiness })} options={[{ value: 'normal', label: 'Normal' }, { value: 'lighter', label: 'Go lighter' }]} />
      <div className="row" style={{ marginTop: 12 }}>
        <button className="ghost" disabled={busy} onClick={() => act(() => api('POST', `/me/days/${view.localDate}/reset`, {}))}>Undo changes</button>
        <button className="ghost" disabled={busy} onClick={() => act(() => api('POST', `/me/days/${view.localDate}/record`, { status: 'skipped' }))}>Skip today</button>
      </div>
    </div>
  );
}
