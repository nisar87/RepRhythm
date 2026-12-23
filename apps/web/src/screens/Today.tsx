import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { TodayView, Workout } from '@reprhythm/contracts';
import { greeting } from '@reprhythm/planning';
import { ApiError, api, cacheToday, cachedToday, flushOutbox, getToday, loadToday, pendingCount, startWorkout, type LocalToday } from '../api.js';
import { WhySheet } from './WhySheet.js';
import { ExerciseArt, TILE, TargetsLabel, muscleName, overlayTargets } from '../Art.js';
import { TrainedMap } from '../BodyMap.js';
import { FULL_GYM_PRESET, type EquipmentId, type Setting } from '@reprhythm/contracts';
import { Chips, ErrorNote, LoadFailed, OfflineNote, Sheet, humanize, shortDate, weekdayName } from '../ui.js';
import { EquipmentPicker, HOME_BASE, kitPayload, type PlaceKit } from '../EquipmentPicker.js';
import { Player } from './Player.js';
import { PlanSheet } from './PlanSheet.js';
import { fmtDur, fmtLoad, fmtSet, loadUnit, setUnits, toShown } from '../units.js';

export function TodayScreen({ onWorkoutChange, onOpenReview, onOpenReminders }: { onWorkoutChange: (inWorkout: boolean) => void; onOpenReview?: () => void; onOpenReminders?: () => void }) {
  // This phone's copy of today shows at once; the fresh one replaces it when it arrives (perf audit F2).
  const [view, setView] = useState<LocalToday | null>(() => { const c = cachedToday(); if (c?.units) setUnits(c.units); return c; });
  const [error, setError] = useState<unknown>(null);
  /** The first load failed with nothing saved to show. */
  const [loadError, setLoadError] = useState<unknown>(null);
  const [retrying, setRetrying] = useState(false);
  /** After a Gym/Home switch: what changed, with an undo (final UX audit M4). */
  const [placeNote, setPlaceNote] = useState<{ from: Setting; to: Setting; changed: number | null } | null>(null);
  const [blockDismissed, setBlockSeen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [sheet, setSheet] = useState<null | 'list' | 'time' | 'place' | 'why' | 'plan'>(null);
  const [finishing, setFinishing] = useState(false);

  // Only the newest request may set the view: an older, slower answer must not overwrite it.
  const seq = useRef(0);
  const first = useRef(true);
  const load = useCallback(async () => {
    const n = ++seq.current;
    const p = first.current ? loadToday() : getToday();
    first.current = false;
    try {
      const t = await p;
      if (n !== seq.current) return;
      if (t.units) setUnits(t.units);
      setView(t);
      setError(null);
      setLoadError(null);
    } catch (e) {
      if (n !== seq.current) return;
      setLoadError(e);
    }
  }, []);
  const retry = async () => {
    setRetrying(true);
    await load();
    setRetrying(false);
  };

  useEffect(() => {
    void load();
    const onVis = () => document.visibilityState === 'visible' && void load();
    // Back online: refresh at once, so "Offline · showing your saved copy" doesn't linger (final UX audit H4).
    const onOnline = () => void load();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
    };
  }, [load]);
  // While an old copy shows, keep trying quietly: a stalled link fires no `online` event.
  const showingSaved = !!(view?.offline || view?.stale);
  useEffect(() => {
    if (!showingSaved) return;
    const t = setInterval(() => { if (navigator.onLine) void load(); }, 30_000);
    return () => clearInterval(t);
  }, [showingSaved, load]);
  useEffect(() => onWorkoutChange(playing), [playing, onWorkoutChange]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      // Saved on the phone too, so a later offline open shows what the server now has (audit B3).
      if (r && typeof r === 'object' && 'state' in r) { setView(r as TodayView); cacheToday(r as TodayView); }
      else await load();
    } catch (e) {
      setError(e);
      await load();
    } finally {
      setBusy(false);
    }
  };

  if (!view) {
    if (loadError) return <LoadFailed what="today’s workout" error={loadError} busy={retrying} onRetry={() => void retry()} offlineText="Today’s workout shows here once you’re back online." />;
    return <p className="muted loading" role="status" aria-busy="true">Loading today…</p>;
  }
  const blockKey = `rr.blockSeen.${view.program?.id ?? ''}.${view.program?.block ?? 1}`;
  const blockSeen = blockDismissed || localStorage.getItem(blockKey) === '1';
  const w = view.workout;
  if (playing && w && view.state === 'active') return <Player view={view} onView={setView} onExit={(finished) => { setPlaying(false); if (finished) setFinishing(true); void load().finally(() => setFinishing(false)); }} />;
  // Just saved: don't flash the in-progress card while the fresh view loads.
  if (finishing) return <p className="muted" role="status">Saving your workout…</p>;

  const date = view.localDate;
  const adapt = (body: Record<string, unknown>) => act(() => api('POST', `/me/days/${date}/adapt`, { ...body, expectedRevision: w?.revision ?? 0 }));
  const switchPlace = (setting: Setting) => {
    if (!w) return;
    const from = w.setting;
    const before = new Set(w.items.map((i) => i.exerciseId));
    setPlaceNote(null);
    void act(async () => {
      // Mid-workout: sets logged offline must reach the server first, so they stay with the exercise they were done on.
      if (view.state === 'active' && (await flushOutbox(), pendingCount() > 0)) throw new ApiError(0, 'offline', 'Your logged sets haven’t synced yet. Connect to the internet, then switch place.');
      const r = await api<TodayView>('POST', `/me/days/${date}/adapt`, { setting, expectedRevision: w.revision });
      const items = r && typeof r === 'object' && 'state' in r ? r.workout?.items : undefined;
      setPlaceNote({ from, to: setting, changed: items ? items.filter((i) => !before.has(i.exerciseId)).length : null });
      return r;
    });
  };
  const start = () =>
    act(async () => {
      const v = await startWorkout(view);
      setView(v);
      if (v.state === 'active') setPlaying(true);
      return v;
    });
  const heroItem = w?.items.find((i) => i.pose) ?? w?.items[0];

  return (
    <div>
      <p className="greeting">{greeting(view.preferredName, new Date().getHours())}</p>
      {view.offline && <OfflineNote />}
      {view.stale && (
        <p className="offline-note" role="status">
          <span aria-hidden="true">●</span> Couldn’t refresh · showing your saved copy
          <button className="link" disabled={retrying} onClick={() => void retry()}>{retrying ? 'Trying…' : 'Try again'}</button>
        </p>
      )}
      {placeNote && w && (
        <div className="place-note" role="status">
          <span>Switched to {placeNote.to === 'gym' ? 'Gym' : 'Home'}{placeNote.changed === null ? '. Today’s exercises now fit what’s there.' : placeNote.changed === 0 ? '. Same exercises fit there.' : ` · ${placeNote.changed} ${placeNote.changed === 1 ? 'exercise' : 'exercises'} changed to fit what’s there.`}</span>
          <span className="row">
            {(view.state === 'workout' || view.state === 'active') && <button className="link" disabled={busy} onClick={() => { const back = placeNote.from; setPlaceNote(null); void adapt({ setting: back }); }}>Undo</button>}
            <button className="link" onClick={() => setPlaceNote(null)}>OK</button>
          </span>
        </div>
      )}

      {(view.state === 'workout' || view.state === 'active') && w && (
        <>
          <section className="tile lilac hero" aria-label="Today's workout">
            <div className="k">{view.state === 'active' ? 'In progress' : 'Today'}{view.program ? ` · Week ${view.program.week} of ${view.program.blockWeeks}${view.program.block > 1 ? ` · Block ${view.program.block}` : ''}` : ''}</div>
            {heroItem?.pose && <ExerciseArt pose={heroItem.pose} targets={overlayTargets(heroItem)} bg={TILE.lilac} frame="finish" title={heroItem.name} />}
            {heroItem?.pose && <TargetsLabel lead={heroItem.name} targets={overlayTargets(heroItem)} />}
            <h1>{w.title}</h1>
            <p className="hero-meta">{count(w.items.length, 'exercise')} · {count(w.items.reduce((n, i) => n + i.sets, 0), 'set')} · about {w.estimatedMinutes} min{view.state === 'active' && w.sets.length ? ' to go' : ''}</p>
            {view.state === 'active' ? (
              <button className="primary" onClick={() => setPlaying(true)}>Continue workout</button>
            ) : (
              <button className="primary" disabled={busy} onClick={start}>{busy ? 'Updating…' : 'Start workout'}</button>
            )}
            <button className="ghost full" style={{ marginTop: 6 }} onClick={() => setSheet('list')}>View workout</button>
          </section>

          <div className="bento2">
            <button className="tile sage clip" disabled={busy} onClick={() => setSheet('place')}>
              <div className="k">Place</div>
              <div className="v">{w.setting === 'gym' ? 'Gym' : 'Home'}</div>
              <div className="s">{busy ? 'Updating…' : 'Change'}</div>
            </button>
            <button className="tile white clip" disabled={busy} onClick={() => setSheet('time')}>
              <div className="k">Time</div>
              <div className="v">{w.estimatedMinutes}<span style={{ fontSize: '.9rem' }}> min</span></div>
              <div className="s">{w.minutesCap ? 'Shortened' : 'Shorten'}</div>
            </button>
          </div>
          <div className="why-row">
            <button className="ghost" onClick={() => setSheet('why')}>Why this plan?</button>
            <button className="ghost" onClick={() => setSheet('plan')}>Save or share plan</button>
            {view.program && <PlanStatus programId={view.program.id} source={view.program.source} onChanged={load} />}
          </div>
        </>
      )}

      {view.state === 'done' && w && <Finished view={view} workout={w} onChanged={load} />}
      {/* Anything else (a plan still being set up): never a blank screen. */}
      {(view.state === 'needs_name' || view.state === 'needs_onboarding') && (
        <section className="tile white hero">
          <h1 style={{ marginTop: 0 }}>Getting your plan ready</h1>
          <p className="muted">This takes a moment.</p>
          <button className="primary" disabled={busy} onClick={() => void load()}>Show today’s workout</button>
        </section>
      )}

      {view.state === 'rest' && (
        <>
          <section className="tile sage hero">
            <div className="k">Today</div>
            {w?.status === 'skipped' ? (
              <>
                <h1 style={{ marginTop: 8 }}>Skipped today</h1>
                <p style={{ marginTop: 0 }}>Your next session picks up where you left off.</p>
                {w.sets.length === 0 && <button className="ghost full" disabled={busy} onClick={() => void act(() => api('POST', `/me/days/${date}/reset`, {}))}>Train after all</button>}
              </>
            ) : (
              <>
                <h1 style={{ marginTop: 8 }}>Rest day</h1>
                <p style={{ marginTop: 0 }}>Recovery is part of the plan.</p>
              </>
            )}
          </section>
          {view.nextTraining && (
            <div className="bento2">
              <div className="tile white"><div className="k">Up next</div><div className="v v-fit">{view.nextTraining.title}</div><div className="s">{weekdayName(view.nextTraining.localDate)}</div></div>
              {!w && <button className="tile white" disabled={busy} onClick={() => adapt({ trainAnyway: true })}><div className="k">Feeling good?</div><div className="v">Train today</div></button>}
            </div>
          )}
          {view.program && <div className="why-row"><button className="ghost" onClick={() => setSheet('plan')}>See, save or share your plan</button></div>}
        </>
      )}

      {view.reconciliation && (
        <div className="catchup" role="group" aria-label="Catch up">
          <span>Log {dayLabel(view.reconciliation.localDate, view.localDate)} {view.reconciliation.title}?</span>
          <button disabled={busy} onClick={() => act(() => api('POST', `/me/days/${view.reconciliation!.localDate}/record`, { status: 'completed' }))}>Done</button>
          <button className="ghost" disabled={busy} onClick={() => act(() => api('POST', `/me/days/${view.reconciliation!.localDate}/record`, { status: 'skipped' }))}>Skipped</button>
        </div>
      )}

      {view.program?.lastBlock && !blockSeen && (
        <section className="block-review" aria-label="Block review">
          <div className="k">Block {view.program.block} starts today</div>
          <p className="block-last">Last block: <b>{view.program.lastBlock.done}</b> of {view.program.lastBlock.planned} sessions</p>
          <div className="bar" role="img" aria-label={`${view.program.lastBlock.done} of ${view.program.lastBlock.planned} sessions`}>
            <span style={{ width: `${Math.min(100, Math.round((100 * view.program.lastBlock.done) / Math.max(1, view.program.lastBlock.planned)))}%` }} />
          </div>
          {view.program.lastBlock.changes.length > 0 ? (
            <>
              <p>These change this block for a fresh angle on the same muscles. Everything else stays, so your strength keeps building.</p>
              <ul className="rot-list">
                {view.program.lastBlock.changes.slice(0, 6).map((c) => <li key={`${c.day}:${c.from}>${c.to}`}>{c.day && <span className="rot-day">{c.day}</span>}<span className="muted">{c.from}</span> → <b>{c.to}</b></li>)}
              </ul>
              {view.program.lastBlock.changes.length > 6 && <p className="muted small" style={{ margin: '4px 0 0' }}>and {view.program.lastBlock.changes.length - 6} more in Why this plan?</p>}
            </>
          ) : <p>Same exercises; loads keep building.</p>}
          <button className="full" style={{ marginTop: 10 }} onClick={() => { localStorage.setItem(blockKey, '1'); setBlockSeen(true); }}>Got it</button>
        </section>
      )}

      {view.checkIn && <ScheduleCheckIn checkIn={view.checkIn} busy={busy} onAccept={(weekdays) => act(() => api('POST', '/me/profile/schedule', { weekdays, expectedRevision: view.checkIn!.profileRevision }))} />}
      {onOpenReminders && view.program && !view.program.lastBlock && !view.checkIn && <ReminderOffer onOpen={onOpenReminders} />}

      {view.state === 'preparing_program' && <p>Preparing your plan…</p>}
      {view.state === 'no_coverage' && (
        <section className="tile lilac hero" aria-label="No workout yet">
          <div className="k">Today</div>
          <h1 style={{ marginTop: 8 }}>No workout yet</h1>
          <p style={{ marginTop: 0 }}>None of the reviewed exercises fit your equipment yet. Your workouts appear as soon as they are approved.</p>
          {onOpenReview && <button className="primary" onClick={onOpenReview}>Open Review</button>}
        </section>
      )}
      <ErrorNote error={error} />

      {sheet === 'plan' && <PlanSheet onClose={() => setSheet(null)} />}
      {sheet === 'why' && w && <WhySheet workout={w} today={[...w.explanation, ...droppedLines(w.droppedItems)]} onStale={load} onClose={() => setSheet(null)} />}
      {sheet === 'list' && w && (
        <Sheet onClose={() => setSheet(null)}>
          <h2 style={{ marginTop: 0 }}>{w.title}</h2>
          <p className="muted small" style={{ marginTop: -6 }}>{count(w.items.length, 'exercise')} · about {w.estimatedMinutes} min · {w.setting === 'gym' ? 'Gym' : 'Home'}</p>
          <ul className="preview">
            <li className="pv-warm">
              <div className="thumb warm-thumb" aria-hidden="true"><b>5</b><small>min</small></div>
              <div className="pv-text">
                <b>Warm-up</b>
                <span className="muted small">Move lightly till warm, then 1–2 easy sets of the first exercise</span>
              </div>
            </li>
            {w.items.map((i) => (
              <li key={i.key}>
                <div className="thumb"><ExerciseArt pose={i.pose} bg={TILE.lilac} frame="finish" title={i.name} /></div>
                <div className="pv-text">
                  <b>{i.name}</b>{i.substitutedFrom ? <span className="pill" style={{ marginLeft: 6 }}>swapped</span> : i.rotatedFrom ? <span className="pill new" style={{ marginLeft: 6 }}>new this block</span> : null}
                  <span className="muted small">{i.sets} × {i.durationSeconds ? fmtDur(i.durationSeconds) : `${i.repsMin === i.repsMax ? i.repsMin : `${i.repsMin}–${i.repsMax}`} reps`}{i.perSide ? ' per side' : ''}</span>
                </div>
              </li>
            ))}
          </ul>
          {droppedLines(w.droppedItems).map((l) => <p key={l} className="muted small">{l}</p>)}
          {w.explanation.map((e, n) => <p key={n} className="muted small">{e}</p>)}
          {view.state === 'workout' && view.edited && (
            <div className="edited-note" role="status">
              <span>{view.extraDay ? 'Extra day: today was a rest day.' : 'You changed today’s workout.'}</span>
              <button className="ghost" disabled={busy} onClick={() => act(() => api('POST', `/me/days/${date}/reset`, {}))}>{view.extraDay ? 'Rest instead' : 'Undo changes'}</button>
            </div>
          )}
          {(view.state === 'workout' || view.state === 'active') && (
            <details className="why-more wk-actions">
              <summary>Workout actions<span className="muted small">{view.state === 'active' ? 'Energy today, or cancel' : 'Energy today, done or skip'}</span></summary>
              <label>Energy today</label>
              <Chips disabled={busy} value={view.readiness} onChange={(readiness) => adapt({ readiness })} options={[{ value: 'normal', label: 'Normal' }, { value: 'lighter', label: 'Go lighter' }]} />
              {view.state === 'workout' && <button className="ghost" disabled={busy} onClick={() => { setSheet(null); void act(() => api('POST', `/me/days/${date}/record`, { status: 'completed' })); }}>Mark as done (no sets logged)</button>}
              {view.state === 'workout' && <button className="ghost skip" disabled={busy} onClick={() => { if (!window.confirm('Skip today’s workout? Your next session picks up where you left off.')) return; setSheet(null); void act(() => api('POST', `/me/days/${date}/record`, { status: 'skipped' })); }}>Skip today</button>}
              {/* Started by mistake: with nothing logged, it goes back to not started (audit B5). */}
              {view.state === 'active' && w.sets.length === 0 && pendingCount() === 0 && <button className="ghost skip" disabled={busy} onClick={() => { setSheet(null); void act(() => api('POST', `/me/days/${date}/reset`, {})); }}>Cancel workout (nothing logged yet)</button>}
            </details>
          )}
          <button className="full" onClick={() => setSheet(null)}>Close</button>
        </Sheet>
      )}
      {sheet === 'place' && w && <PlaceSheet current={w.setting} busy={busy} active={view.state === 'active'} onClose={() => setSheet(null)} onPick={(setting) => { setSheet(null); switchPlace(setting); }} />}
      {sheet === 'time' && w && (
        <Sheet onClose={() => setSheet(null)}>
          <h2 style={{ marginTop: 0 }}>How much time do you have?</h2>
          <Chips label="How much time do you have?" disabled={busy} value={w.minutesCap ?? 0} onChange={(m) => { void adapt({ minutesCap: m === 0 ? null : m }); setSheet(null); }} options={timeOptions(w)} />
          <p className="muted small">We keep the main lifts and drop the smaller ones first.</p>
        </Sheet>
      )}
    </div>
  );
}

function Finished({ view, workout: w, onChanged }: { view: LocalToday; workout: Workout; onChanged: () => void }) {
  const [effort, setEffort] = useState(w.effortFeedback);
  // Each set is converted to the shown unit before adding, so 135 lb × 8 reads 1,080 lb, not a kg round-trip.
  // Machine assistance is help, not weight lifted (audit B10).
  const assisted = new Set(w.items.filter((i) => i.loadType === 'assisted_kg').map((i) => i.key));
  const lifted = w.sets.filter((x) => !assisted.has(x.itemKey));
  const volume = lifted.reduce((s, x) => s + (x.reps ?? 0) * (x.loadKg ? Math.round(toShown(x.loadKg) * 10) / 10 : 0), 0);
  // An exercise split by a mid-workout place switch counts once (key + "h"/"g").
  const base = (k: string) => k.replace(/[hg]+$/, '');
  const exercises = new Set(w.items.map((i) => base(i.key))).size;
  const minutes = w.startedAt && w.finishedAt ? Math.max(1, Math.round((Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 60000)) : null;
  const done = new Set(w.sets.map((s) => base(s.itemKey))).size;
  const partial = w.status === 'partial';
  const best = w.items
    .map((i) => ({ i, top: Math.max(0, ...lifted.filter((s) => s.itemKey === i.key).map((s) => s.loadKg ?? 0)) }))
    .sort((a, b) => b.top - a.top)[0];
  const reps = w.sets.reduce((n, x) => n + (x.reps ?? 0), 0);
  const topSet = [...w.sets].sort((a, b) => (b.reps ?? 0) - (a.reps ?? 0))[0];
  const topReps = topSet?.reps ?? 0;
  const topRepsName = w.items.find((i) => i.key === topSet?.itemKey)?.name ?? '';
  // Cardio and holds are logged as time, not reps.
  const heldSecs = w.sets.reduce((n, x) => n + (x.durationSeconds ?? 0), 0);
  const longest = [...w.sets].sort((a, b) => (b.durationSeconds ?? 0) - (a.durationSeconds ?? 0))[0];
  const longestName = w.items.find((i) => i.key === longest?.itemKey)?.name ?? '';
  return (
    <>
      <section className="tile plum hero" aria-label={partial ? 'Workout partly done' : 'Workout done'}>
        <div className="spread" style={{ alignItems: 'flex-start' }}>
          <div>
            {/* The same words as History and the finish sheet: Done / Partly done (final UX audit H5). */}
            <div className="k">{partial ? 'Partly done' : 'Workout done'}</div>
            <h1 className="fit-title" style={{ marginTop: 8, marginBottom: 4 }}>{w.title}</h1>
            <div style={{ opacity: 0.85 }}>{w.oneTap && w.sets.length === 0 ? 'Marked as done' : partial ? `${done} of ${exercises} exercises. That still counts.` : 'Nice work. That counts.'}</div>
          </div>
          <div className="badge" aria-hidden="true">✓</div>
        </div>
      </section>
      <div className="bento2">
        <div className="tile lilac"><div className="k">Sets</div><div className="v">{w.sets.length}</div><div className="s">{done} of {exercises} exercises</div></div>
        <div className="tile white"><div className="k">Time</div><div className="v">{minutes ?? '—'}<span style={{ fontSize: '.9rem' }}> min</span></div><div className="s">{w.setting === 'gym' ? 'at the gym' : 'at home'}</div></div>
        {volume > 0 ? (
          <div className="tile sage"><div className="k">Volume</div><div className="v">{Math.round(volume).toLocaleString()}<span style={{ fontSize: '.9rem' }}> {loadUnit()}</span></div><div className="s">reps × weight</div></div>
        ) : reps === 0 && heldSecs > 0 ? (
          <div className="tile sage"><div className="k">Active time</div><div className="v">{fmtDur(heldSecs)}</div><div className="s">cardio and holds</div></div>
        ) : (
          <div className="tile sage"><div className="k">Reps</div><div className="v">{reps}</div><div className="s">in total</div></div>
        )}
        {best && best.top > 0 ? (
          <div className="tile white"><div className="k">Heaviest</div><div className="v">{fmtLoad(best.top)}</div><div className="s">{best.i.name}</div></div>
        ) : topReps === 0 && (longest?.durationSeconds ?? 0) > 0 ? (
          <div className="tile white"><div className="k">Longest set</div><div className="v">{fmtDur(longest!.durationSeconds!)}</div><div className="s">{longestName}</div></div>
        ) : (
          <div className="tile white"><div className="k">Best set</div><div className="v">{topReps}<span style={{ fontSize: '.9rem' }}> reps</span></div><div className="s">{topRepsName}</div></div>
        )}
      </div>
      {view.syncPending && w.sets.length > 0 ? (
        <div className="tile white trained" role="status"><div className="k">Muscles trained</div><p className="muted small" style={{ margin: '6px 0 0' }}>Muscle summary available after sync.</p></div>
      ) : (w.musclesTrained?.length ?? 0) > 0 && <MusclesTrained muscles={w.musclesTrained} />}
      {w.sets.length > 0 && (
        <>
          <h2 style={{ margin: '18px 0 0' }}>What you logged</h2>
          <ul className="recap">
            {w.items.filter((i) => w.sets.some((x) => x.itemKey === i.key)).flatMap((i) => {
              // Sets logged before a swap belong to the exercise actually done, as History records them.
              const all = w.sets.filter((x) => x.itemKey === i.key).sort((a, b) => a.setIndex - b.setIndex);
              return [...new Set(all.map((x) => x.exerciseId))].map((exId) => ({ i, exId, ss: all.filter((x) => x.exerciseId === exId), name: exId === i.exerciseId ? i.name : i.earlierNames?.[exId] ?? humanize(exId) }));
            }).map(({ i, exId, ss, name }) => {
              return (
                <li key={`${i.key}:${exId}`}>
                  <div className="thumb">{exId === i.exerciseId ? <ExerciseArt pose={i.pose} bg={TILE.lilac} frame="finish" title={name} /> : <span className="muted small" aria-hidden="true">⇄</span>}</div>
                  <div style={{ minWidth: 0 }}>
                    <b>{name}</b>
                    <div className="sets">{ss.map((x) => <span key={x.id}>{fmtSet(x)}</span>)}</div>
                  </div>
                </li>
              );
            })}
          </ul>
          {done < exercises && <p className="muted small" style={{ margin: '8px 4px 0' }}>Not done today: {w.items.filter((i) => !w.sets.some((x) => base(x.itemKey) === base(i.key)) && i.key === base(i.key)).map((i) => i.name).join(', ')}</p>}
        </>
      )}
      {!effort && (
        <div className="tile white" style={{ marginTop: 10 }}>
          <div className="k" id="recap-effort">How did it feel?</div>
          <div style={{ marginTop: 8 }}>
            <Chips label="How did it feel?" value={effort} onChange={(e) => { setEffort(e); api('POST', `/me/workouts/${w.id}/effort`, { effort: e }).then(onChanged, () => setEffort(null)); }} options={[{ value: 'easy', label: 'Easy' }, { value: 'about_right', label: 'About right' }, { value: 'too_hard', label: 'Too hard' }]} />
          </div>
        </div>
      )}
      {/* Offline, the saved view still points at the workout just done: show the next one only once it's synced. */}
      {view.nextTraining && !(view.syncPending && view.nextTraining.title === w.title) && (
        <div className="tile lilac" style={{ marginTop: 10 }}>
          <div className="k">Up next</div>
          <div className="spread"><div className="v">{view.nextTraining.title}</div><div style={{ fontWeight: 700 }}>{weekdayName(view.nextTraining.localDate)}</div></div>
        </div>
      )}
    </>
  );
}

/** Finished workout: the muscles trained directly, on the body map, with logged working sets each. */
function MusclesTrained({ muscles }: { muscles: Workout['musclesTrained'] }) {
  return (
    <section className="tile white trained" aria-label="Muscles trained">
      <div className="k">Muscles trained</div>
      <TrainedMap targets={muscles.map((m) => m.target)} />
      <ul className="trained-list">
        {muscles.map((m) => (
          <li key={m.target}><span className="dot" aria-hidden="true" />{muscleName(m.target)}<b>{m.sets} {m.sets === 1 ? 'set' : 'sets'}</b></li>
        ))}
      </ul>
    </section>
  );
}

interface EquipmentInfo { gym: { items: EquipmentId[] } | null; home: { items: EquipmentId[] } | null }

/** Gym / Home picker. A place without saved equipment is set up right here. */
/** "1 exercise", "3 sets". */
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

function PlaceSheet({ current, busy, active, onClose, onPick }: { current: Setting; busy: boolean; active: boolean; onClose: () => void; onPick: (s: Setting) => void }) {
  const [eq, setEq] = useState<EquipmentInfo | null>(null);
  const [setup, setSetup] = useState<Setting | null>(null);
  const [kit, setKit] = useState<PlaceKit>({ items: [], mini: [], long: [] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => void api<{ equipment: EquipmentInfo }>('GET', '/me/profile').then((r) => setEq(r.equipment)).catch(setError), []);

  const begin = (s: Setting) => {
    setKit(s === 'gym' ? { items: [...FULL_GYM_PRESET], mini: ['light', 'medium', 'heavy'], long: ['light', 'medium', 'heavy'] } : { items: [...HOME_BASE], mini: [], long: [] });
    setSetup(s);
  };
  const save = async () => {
    if (!setup) return;
    setSaving(true);
    try {
      await api('PUT', `/me/equipment/${setup}`, kitPayload(kit));
      onPick(setup);
    } catch (e) {
      setError(e);
      setSaving(false);
    }
  };
  const option = (s: Setting, label: string, icon: ReactNode) => {
    const have = eq?.[s];
    const on = s === current;
    return (
      <button key={s} className={`place-opt ${on ? 'on' : ''}`} aria-pressed={on} disabled={busy || !eq} onClick={() => (on ? onClose() : have ? onPick(s) : begin(s))}>
        <span className="place-icon" aria-hidden>{icon}</span>
        <span className="place-text"><b>{label}</b><span className="small muted">{on ? 'Today’s workout' : have ? `${have.items.length} items saved` : 'Add your equipment'}</span></span>
        {on && <span className="place-check" aria-hidden>✓</span>}
      </button>
    );
  };
  return (
    <Sheet onClose={onClose}>
      {!setup ? (
        <>
          <h2 style={{ marginTop: 0 }}>Where are you training today?</h2>
          <div className="stack">{option('gym', 'Gym', <GymIcon />)}{option('home', 'Home', <HomeIcon />)}</div>
          <p className="muted small">{active ? 'Sets you’ve done stay as they are; the rest switch to what’s there.' : 'Today’s exercises change to match what’s there. Your plan stays the same.'}</p>
        </>
      ) : (
        <>
          <h2 style={{ marginTop: 0 }}>What do you have at {setup === 'home' ? 'home' : 'the gym'}?</h2>
          <p className="muted small" style={{ marginTop: -6 }}>Tap what you have. Change it any time in Settings.</p>
          <EquipmentPicker setting={setup} value={kit} onChange={setKit} />
          <button className="primary" style={{ marginTop: 14 }} disabled={saving || kit.items.length === 0} onClick={() => void save()}>{saving ? 'Saving…' : `Save and train ${setup === 'home' ? 'at home' : 'at the gym'}`}</button>
          <button className="ghost full" onClick={() => setSetup(null)}>Back</button>
        </>
      )}
      <ErrorNote error={error} />
    </Sheet>
  );
}

const GymIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><rect x="6" y="11" width="12" height="2" rx="1" /><rect x="3" y="7" width="3.5" height="10" rx="1.2" /><rect x="17.5" y="7" width="3.5" height="10" rx="1.2" /><rect x="1" y="9.5" width="2" height="5" rx="1" /><rect x="21" y="9.5" width="2" height="5" rx="1" /></svg>
);
const HomeIcon = () => (
  <svg viewBox="0 0 24 24" width="26" height="26"><path d="M12 3 2 11h3v9h5v-6h4v6h5v-9h3z" fill="currentColor" /></svg>
);

/** Shorter options only: offering 45 min to shorten a 40-min session makes no sense (final UX audit H5). */
function timeOptions(w: Workout): { value: number; label: string }[] {
  // Once capped, the full length is unknown here, so every option stays.
  const shorter = [20, 30, 45].filter((m) => w.minutesCap || m < w.estimatedMinutes);
  return [...shorter.map((m) => ({ value: m, label: `${m} min` })), { value: 0, label: 'Full session' }];
}

/** "yesterday’s", "Thursday’s" (within a week) or "12 Dec’s". */
function dayLabel(date: string, today: string) {
  const days = Math.round((Date.parse(today) - Date.parse(date)) / 86_400_000);
  if (days === 1) return 'yesterday’s';
  if (days > 1 && days < 7) return `${weekdayName(date)}’s`;
  return `${shortDate(date)}’s`;
}

/** Short grouped lines for the Why sheet: one sentence per cause, not one per exercise. */
function droppedLines(items: { name: string; reason: string }[]): string[] {
  const groups = new Map<string, string[]>();
  for (const d of items) {
    if (/Removed today/.test(d.reason)) continue;
    const r = /^Sets moved to (.+)$/.exec(d.reason);
    const key = r ? `moved:${r[1]}` : /restriction/.test(d.reason) ? 'limit' : /setting|equipment/.test(d.reason) ? 'kit' : d.reason;
    groups.set(key, [...(groups.get(key) ?? []), d.name]);
  }
  return [...groups].map(([key, names]) => {
    const list = names.join(', ');
    if (key.startsWith('moved:')) return `${list}: sets moved to ${key.slice(6)}.`;
    if (key === 'limit') return `Left out for your limits: ${list}.`;
    if (key === 'kit') return `Not possible with this kit: ${list}.`;
    return `${list}: ${key}.`;
  });
}

interface GenStatus { state: 'personal' | 'running' | 'not_started' | 'failed' | 'off'; message: string; canRetry: boolean; programId: string | null; lastAttemptAt?: string | null }

/**
 * Accurate personal-plan status. Starts a design only when none exists for the
 * current plan inputs (first plan, or goals/priorities/schedule changed); the
 * server dedupes and reuses saved plans, so routine use never triggers one.
 */
function PlanStatus({ programId, source, onChanged }: { programId: string; source: string; onChanged: () => void }) {
  const [st, setSt] = useState<GenStatus | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  /** The person tapped Try again here: only then is a failure theirs to hear about. */
  const [retried, setRetried] = useState(false);
  const check = useCallback(async () => {
    try {
      const s = await api<GenStatus>('GET', '/me/programs/status');
      setSt(s);
      return s;
    } catch {
      return null;
    }
  }, []);
  const begin = useCallback(async (force: boolean) => {
    setAsked(programId);
    if (force) setRetried(true);
    setSt((s) => ({ state: 'running', message: '', canRetry: false, programId: s?.programId ?? null, lastAttemptAt: new Date().toISOString() }));
    await api('POST', '/me/programs/prepare', { force }).catch(() => undefined);
  }, [programId]);
  useEffect(() => { void check(); }, [check, programId]);
  // A personal plan for these inputs is saved but this screen still shows the starter: reload.
  useEffect(() => { if (st?.state === 'personal' && st.programId && st.programId !== programId) onChanged(); }, [st, programId, onChanged]);
  useEffect(() => {
    if (st?.state === 'not_started' && asked !== programId) void begin(false);
  }, [st, asked, programId, begin]);
  useEffect(() => {
    if (st?.state !== 'running') return;
    const t = setInterval(async () => {
      await check();
    }, 12000);
    return () => clearInterval(t);
  }, [st?.state, check, programId, onChanged]);
  // Wording (final UX audit H6): a new person sees a plan that is ready, never a failure they didn't ask about.
  if (source !== 'template' || st?.state === 'personal') return <span className="muted small">Personal plan</span>;
  if (st?.state === 'running') {
    return <span className="muted small plan-status" role="status">Your plan is ready. A more personal version is being prepared{designingFor(st.lastAttemptAt)} · usually 2–4 min.</span>;
  }
  if (st?.state === 'failed' && retried) {
    return (
      <span className="muted small plan-status" role="status">
        Couldn’t finish the personal version. Your plan still fits your goals, days, kit and limits.
        {st.canRetry && <> <button className="link" onClick={() => void begin(true)}>Try again</button></>}
      </span>
    );
  }
  return (
    <span className="muted small plan-status">
      Your plan · built for your goals, days, kit and limits.
      {st?.state === 'failed' && st.canRetry && <> <button className="link" onClick={() => void begin(true)}>Personalise further</button></>}
    </span>
  );
}

/** " (3 min so far)" once a design has run a minute or more. */
function designingFor(since: string | null | undefined): string {
  const mins = since ? Math.floor((Date.now() - Date.parse(since)) / 60_000) : 0;
  return mins >= 1 ? ` (${mins} min so far)` : '';
}

const OFFER_KEY = 'rr.pref.reminderOffer';

/** REM-01: reminders are offered once, after setup; off unless the person turns them on. */
function ReminderOffer({ onOpen }: { onOpen: () => void }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (localStorage.getItem(OFFER_KEY)) return;
    let live = true;
    api<{ daily: boolean; missedPrompt: boolean }>('GET', '/me/reminders')
      .then((r) => {
        if (!live) return;
        if (r.daily || r.missedPrompt) localStorage.setItem(OFFER_KEY, 'done');
        else setShow(true);
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, []);
  if (!show) return null;
  const done = () => { localStorage.setItem(OFFER_KEY, 'done'); setShow(false); };
  return (
    <section className="tile white reminder-offer" aria-label="Reminders">
      <span><b>A nudge on training days?</b><span className="muted small">Off unless you turn it on. You pick the time.</span></span>
      <span className="row">
        <button className="ghost" onClick={done}>Not now</button>
        <button className="primary" onClick={() => { done(); onOpen(); }}>Set up</button>
      </span>
    </section>
  );
}

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayList = (days: number[]) => days.map((d) => DAY_SHORT[d]).join(', ');

/** Spec §7: repeated schedule mismatch. A brief check-in; the plan changes only if they tap Change. */
function ScheduleCheckIn({ checkIn, busy, onAccept }: { checkIn: NonNullable<TodayView['checkIn']>; busy: boolean; onAccept: (weekdays: number[]) => void }) {
  const key = `rr.pref.checkIn.${checkIn.current.join('')}-${checkIn.suggested.join('')}`;
  const [hidden, setHidden] = useState(() => localStorage.getItem(key) === 'kept');
  if (hidden) return null;
  const avg = Math.round(checkIn.done.reduce((a, b) => a + b, 0) / checkIn.done.length);
  return (
    <section className="tile white checkin" aria-label="Schedule check-in">
      <div className="k">Your weeks lately</div>
      <div className="week-dots" role="img" aria-label={`Sessions in the last three weeks: ${checkIn.done.join(', ')}`}>
        {checkIn.done.map((n, i) => <span key={i}><b>{n}</b><span className="muted small">/{checkIn.current.length}</span></span>)}
      </div>
      <p style={{ margin: '6px 0' }}>
        {checkIn.kind === 'fewer'
          ? <>About {avg} sessions a week. Plan for <b>{dayList(checkIn.suggested)}</b>?</>
          : <>You often train on other days. Move to <b>{dayList(checkIn.suggested)}</b>?</>}
      </p>
      <span className="row">
        <button className="ghost" disabled={busy} onClick={() => { localStorage.setItem(key, 'kept'); setHidden(true); }}>Keep {dayList(checkIn.current)}</button>
        <button className="primary" disabled={busy} onClick={() => onAccept(checkIn.suggested)}>Change</button>
      </span>
    </section>
  );
}
