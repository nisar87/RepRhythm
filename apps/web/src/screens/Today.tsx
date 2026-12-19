import { useCallback, useEffect, useState } from 'react';
import type { TodayView, Workout } from '@reprhythm/contracts';
import { greeting } from '@reprhythm/planning';
import { api, getToday } from '../api.js';
import { ExerciseArt, TILE } from '../Art.js';
import { Chips, ErrorNote, Sheet, shortDate, weekdayName } from '../ui.js';
import { Player } from './Player.js';

export function TodayScreen({ onWorkoutChange }: { onWorkoutChange: (inWorkout: boolean) => void }) {
  const [view, setView] = useState<TodayView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [sheet, setSheet] = useState<null | 'list' | 'time'>(null);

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

  const act = async (fn: () => Promise<unknown>) => {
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
  if (playing && w && view.state === 'active') return <Player view={view} onView={setView} onExit={() => { setPlaying(false); void load(); }} />;

  const date = view.localDate;
  const adapt = (body: Record<string, unknown>) => act(() => api('POST', `/me/days/${date}/adapt`, { ...body, expectedRevision: w?.revision ?? 0 }));
  const start = () =>
    act(async () => {
      await api('POST', `/me/days/${date}/start`, {});
      const v = await getToday();
      setView(v);
      if (v.state === 'active') setPlaying(true);
      return v;
    });
  const heroItem = w?.items.find((i) => i.pose) ?? w?.items[0];

  return (
    <div>
      <p className="greeting">{greeting(view.preferredName, new Date().getHours())}</p>

      {view.reconciliation && (
        <div className="tile peach" style={{ marginBottom: 12 }}>
          <div className="k">Catch up</div>
          <p style={{ margin: '6px 0 10px', fontWeight: 650 }}>Did you do {view.reconciliation.title} on {shortDate(view.reconciliation.localDate)}?</p>
          <div className="bento2" style={{ marginTop: 0 }}>
            <button disabled={busy} onClick={() => act(() => api('POST', `/me/days/${view.reconciliation!.localDate}/record`, { status: 'completed' }))}>Yes, done</button>
            <button disabled={busy} onClick={() => act(() => api('POST', `/me/days/${view.reconciliation!.localDate}/record`, { status: 'skipped' }))}>Skipped</button>
          </div>
        </div>
      )}

      {(view.state === 'workout' || view.state === 'active') && w && (
        <>
          <section className="tile lilac hero" aria-label="Today's workout">
            <div className="k">{view.state === 'active' ? 'In progress' : 'Today'}{view.program ? ` · Week ${view.program.week} of ${view.program.blockWeeks}` : ''}</div>
            {heroItem && <ExerciseArt pose={heroItem.pose} targets={heroItem.targets} bg={TILE.lilac} frame="finish" title={heroItem.name} />}
            <h1>{w.title}</h1>
            {view.state === 'active' ? (
              <button className="primary" onClick={() => setPlaying(true)}>Continue workout</button>
            ) : (
              <button className="primary" disabled={busy} onClick={start}>Start workout</button>
            )}
          </section>

          <div className="bento3">
            <button
              className="tile sage"
              disabled={busy || view.state === 'active'}
              aria-label={`Training at ${w.setting}. Tap to switch.`}
              onClick={() => adapt({ setting: w.setting === 'gym' ? 'home' : 'gym' })}
            >
              <div className="k">Place</div>
              <div className="v">{w.setting === 'gym' ? 'Gym' : 'Home'}</div>
              <div className="s">{busy ? 'Updating…' : view.state === 'active' ? '' : 'Tap to switch'}</div>
            </button>
            <button className="tile peach" disabled={view.state === 'active'} onClick={() => setSheet('time')} aria-label={`About ${w.estimatedMinutes} minutes. Tap to change.`}>
              <div className="k">Time</div>
              <div className="v">{w.estimatedMinutes}<span style={{ fontSize: '.9rem' }}> min</span></div>
              <div className="s">{w.minutesCap ? 'Shortened' : 'Tap to shorten'}</div>
            </button>
            <button className="tile white" onClick={() => setSheet('list')} aria-label={`${w.items.length} exercises. View workout.`}>
              <div className="k">Moves</div>
              <div className="v">{w.items.length}</div>
              <div className="s">exercises</div>
            </button>
          </div>
          <button className="full" style={{ marginTop: 10 }} onClick={() => setSheet('list')}>View workout</button>
          {view.program?.source === 'template' && <p className="muted small">Starter plan from your answers. Your personalised plan replaces it when ready.</p>}
        </>
      )}

      {view.state === 'done' && w && <Finished view={view} workout={w} onChanged={load} />}

      {view.state === 'rest' && (
        <>
          <section className="tile sage hero">
            <div className="k">Today</div>
            <h1 style={{ marginTop: 8 }}>Rest day</h1>
            <p style={{ marginTop: 0 }}>Recovery is part of the plan.</p>
          </section>
          {view.nextTraining && (
            <div className="bento2">
              <div className="tile white"><div className="k">Up next</div><div className="v">{view.nextTraining.title}</div><div className="s">{weekdayName(view.nextTraining.localDate)}</div></div>
              {!w && <button className="tile peach" disabled={busy} onClick={() => adapt({ trainAnyway: true })}><div className="k">Feeling good?</div><div className="v">Train</div><div className="s">anyway</div></button>}
            </div>
          )}
        </>
      )}

      {view.state === 'preparing_program' && <p>Preparing your plan…</p>}
      <ErrorNote error={error} />

      {sheet === 'list' && w && (
        <Sheet onClose={() => setSheet(null)}>
          <h2 style={{ marginTop: 0 }}>{w.title}</h2>
          <ul className="plain">
            {w.items.map((i, n) => (
              <li key={i.key} className="spread">
                <span><span className="muted">{n + 1}.</span> {i.name}{i.substitutedFrom && <span className="pill" style={{ marginLeft: 6 }}>swapped</span>}</span>
                <span className="muted small" style={{ whiteSpace: 'nowrap' }}>{i.sets} × {i.durationSeconds ? `${i.durationSeconds}s` : `${i.repsMin}–${i.repsMax}`}</span>
              </li>
            ))}
          </ul>
          {w.droppedItems.length > 0 && <p className="muted small">Left out today: {w.droppedItems.map((d) => d.name).join(', ')}</p>}
          {w.explanation.map((e, n) => <p key={n} className="muted small">{e}</p>)}
          {view.state === 'workout' && (
            <>
              <label>Energy today</label>
              <Chips disabled={busy} value={w.explanation.some((e) => /lighter/i.test(e)) ? 'lighter' : 'normal'} onChange={(readiness) => adapt({ readiness })} options={[{ value: 'normal', label: 'Normal' }, { value: 'lighter', label: 'Go lighter' }]} />
              <div className="row" style={{ marginTop: 12 }}>
                <button className="ghost" disabled={busy} onClick={() => act(() => api('POST', `/me/days/${date}/reset`, {}))}>Undo changes</button>
                <button className="ghost" disabled={busy} onClick={() => { setSheet(null); void act(() => api('POST', `/me/days/${date}/record`, { status: 'skipped' })); }}>Skip today</button>
              </div>
            </>
          )}
          <button className="full" onClick={() => setSheet(null)}>Close</button>
        </Sheet>
      )}
      {sheet === 'time' && w && (
        <Sheet onClose={() => setSheet(null)}>
          <h2 style={{ marginTop: 0 }}>How much time do you have?</h2>
          <Chips disabled={busy} value={w.minutesCap ?? 0} onChange={(m) => { void adapt({ minutesCap: m === 0 ? null : m }); setSheet(null); }} options={[{ value: 20, label: '20 min' }, { value: 30, label: '30 min' }, { value: 45, label: '45 min' }, { value: 0, label: 'Full session' }]} />
          <p className="muted small">We keep the main lifts and drop the smaller ones first.</p>
        </Sheet>
      )}
    </div>
  );
}

function Finished({ view, workout: w, onChanged }: { view: TodayView; workout: Workout; onChanged: () => void }) {
  const [effort, setEffort] = useState(w.effortFeedback);
  const volume = Math.round(w.sets.reduce((s, x) => s + (x.reps ?? 0) * (x.loadKg ?? 0), 0));
  const minutes = w.startedAt && w.finishedAt ? Math.max(1, Math.round((Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 60000)) : null;
  const done = new Set(w.sets.map((s) => s.itemKey)).size;
  const best = w.items
    .map((i) => ({ i, top: Math.max(0, ...w.sets.filter((s) => s.itemKey === i.key).map((s) => s.loadKg ?? 0)) }))
    .sort((a, b) => b.top - a.top)[0];
  const reps = w.sets.reduce((n, x) => n + (x.reps ?? 0), 0);
  const topSet = [...w.sets].sort((a, b) => (b.reps ?? 0) - (a.reps ?? 0))[0];
  const topReps = topSet?.reps ?? 0;
  const topRepsName = w.items.find((i) => i.key === topSet?.itemKey)?.name ?? '';
  const heroItem = w.items.find((i) => i.pose) ?? w.items[0];
  return (
    <>
      <section className="tile plum hero" aria-label="Workout complete">
        <div className="spread" style={{ alignItems: 'flex-start' }}>
          <div>
            <div className="k">Workout complete</div>
            <h1 style={{ marginTop: 8, marginBottom: 4 }}>{w.title}</h1>
            <div style={{ opacity: 0.85 }}>{w.oneTap && w.sets.length === 0 ? 'Marked as done' : 'Nice work. That counts.'}</div>
          </div>
          <div className="badge" aria-hidden="true">✓</div>
        </div>
        {heroItem?.pose && (
          <div style={{ background: TILE.lilac, borderRadius: 18, marginTop: 14, padding: '6px 4px' }}>
            <ExerciseArt pose={heroItem.pose} targets={heroItem.targets} bg={TILE.lilac} frame="finish" title={heroItem.name} />
          </div>
        )}
      </section>
      <div className="bento2">
        <div className="tile lilac"><div className="k">Sets</div><div className="v">{w.sets.length}</div><div className="s">{done} of {w.items.length} exercises</div></div>
        <div className="tile peach"><div className="k">Time</div><div className="v">{minutes ?? '—'}<span style={{ fontSize: '.9rem' }}> min</span></div><div className="s">{w.setting === 'gym' ? 'at the gym' : 'at home'}</div></div>
        {volume > 0 ? (
          <div className="tile sage"><div className="k">Volume</div><div className="v">{volume.toLocaleString()}<span style={{ fontSize: '.9rem' }}> kg</span></div><div className="s">reps × weight</div></div>
        ) : (
          <div className="tile sage"><div className="k">Reps</div><div className="v">{reps}</div><div className="s">in total</div></div>
        )}
        {best && best.top > 0 ? (
          <div className="tile white"><div className="k">Heaviest</div><div className="v">{best.top} kg</div><div className="s">{best.i.name}</div></div>
        ) : (
          <div className="tile white"><div className="k">Best set</div><div className="v">{topReps}<span style={{ fontSize: '.9rem' }}> reps</span></div><div className="s">{topRepsName}</div></div>
        )}
      </div>
      {!effort && (
        <div className="tile white" style={{ marginTop: 10 }}>
          <div className="k">How did it feel?</div>
          <div style={{ marginTop: 8 }}>
            <Chips value={effort} onChange={(e) => { setEffort(e); void api('POST', `/me/workouts/${w.id}/effort`, { effort: e }).then(onChanged); }} options={[{ value: 'easy', label: 'Easy' }, { value: 'about_right', label: 'About right' }, { value: 'too_hard', label: 'Too hard' }]} />
          </div>
        </div>
      )}
      {view.nextTraining && (
        <div className="tile lilac" style={{ marginTop: 10 }}>
          <div className="k">Up next</div>
          <div className="spread"><div className="v">{view.nextTraining.title}</div><div style={{ fontWeight: 700 }}>{weekdayName(view.nextTraining.localDate)}</div></div>
        </div>
      )}
    </>
  );
}
