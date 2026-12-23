import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { EquipmentId, PoseSet, SetLog, TodayView, WorkoutItem } from '@reprhythm/contracts';
import { api, cacheToday, finishWorkout, newSetId, pendingCount, pendingSets, prefs, queueSet, removeLoggedSet } from '../api.js';
import { Chips, ErrorNote, Sheet, Stepper, humanize, useNow } from '../ui.js';
import { ExerciseArt, TILE, TargetsLabel, overlayTargets } from '../Art.js';
import { ClockPicto, EquipPicto, LimitPicto } from '../Pictos.js';
import { fmtDur, fmtSet, fromShown, loadStep, loadUnit, localizeText, toShown } from '../units.js';

interface Option { id: string; name: string; cues: string[]; why?: string | null; alt: { start: string; finish: string } | null; status: string; pose: PoseSet | null; equipment: EquipmentId[][] }

const REST_KEY = 'rr.restEnd';

export function Player({ view, onView, onExit }: { view: TodayView; onView: (v: TodayView) => void; onExit: (finished?: boolean) => void }) {
  const w = view.workout!;
  const [idx, setIdx] = useState(() => {
    const done = new Set(w.sets.map((s) => s.itemKey));
    const first = w.items.findIndex((i) => !done.has(i.key) || w.sets.filter((s) => s.itemKey === i.key).length < i.sets);
    return first < 0 ? 0 : first;
  });
  const [local, setLocal] = useState<SetLog[]>(() => pendingSets(w.id));
  // A rest left running from an earlier session (closed mid-rest yesterday) is ignored (audit B11).
  const [restEnd, setRestEndState] = useState<number | null>(() => { const t = Number(localStorage.getItem(REST_KEY)) || null; return t && t > Date.now() - 10 * 60_000 ? t : null; });
  const [sheet, setSheet] = useState<null | 'swap' | 'pain' | 'finish' | 'info'>(null);
  const [error, setError] = useState<unknown>(null);
  const [extra, setExtra] = useState(false);

  // Keep the screen on during the workout, so the rest timer stays visible (audit G5). Browsers
  // release the lock when the app goes to the background; it is asked for again on return.
  useEffect(() => {
    type Lock = { release: () => Promise<void> };
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Lock> } }).wakeLock;
    if (!wl) return;
    let lock: Lock | null = null;
    let gone = false;
    const take = () => { if (document.visibilityState === 'visible') wl.request('screen').then((l) => { if (gone) void l.release(); else lock = l; }).catch(() => undefined); };
    take();
    document.addEventListener('visibilitychange', take);
    return () => { gone = true; document.removeEventListener('visibilitychange', take); void lock?.release().catch(() => undefined); };
  }, []);

  // The server refused a queued set (impossible numbers): drop its chip and say so.
  useEffect(() => {
    const onRejected = (ev: Event) => {
      const why = (ev as CustomEvent<string | undefined>).detail?.replace(/\.$/, '');
      setLocal(pendingSets(w.id));
      setError(new Error(`A set couldn’t be saved${why ? `: ${why}` : ''}. Log it again if you still need it.`));
    };
    window.addEventListener('rr:set-rejected', onRejected);
    return () => window.removeEventListener('rr:set-rejected', onRejected);
  }, [w.id]);

  const setRestEnd = (t: number | null) => {
    if (t) localStorage.setItem(REST_KEY, String(t));
    else localStorage.removeItem(REST_KEY);
    setRestEndState(t);
  };

  const allSets = useMemo(() => {
    const ids = new Set(w.sets.map((s) => s.id));
    return [...w.sets, ...local.filter((s) => !ids.has(s.id))];
  }, [w.sets, local]);

  // A double tap lands its second tap on whatever replaced the first button (next set's Log, or Next): ignore taps for a moment after a log.
  const lastLog = useRef(0);
  const item = w.items[idx];
  if (!item) return null;
  const onKey = allSets.filter((s) => s.itemKey === item.key);
  // Sets done on the exercise this one replaced (a swap or "This hurts") don't count toward it (UX audit B2).
  // Cut short by a move to another place: every set done counts, whichever exercise it was on.
  const closed = item.notes.some((n) => n.includes('the rest continue at'));
  const itemSets = onKey.filter((s) => closed || s.exerciseId === item.exerciseId).sort((a, b) => a.setIndex - b.setIndex);
  const before = closed ? [] : onKey.filter((s) => s.exerciseId !== item.exerciseId);

  const logSet = (s: Omit<SetLog, 'id' | 'itemKey' | 'exerciseId' | 'setIndex' | 'loggedAt'>) => {
    if (Date.now() - lastLog.current < 800) return false;
    lastLog.current = Date.now();
    const set: SetLog = { ...s, id: newSetId(), itemKey: item.key, exerciseId: item.exerciseId, setIndex: onKey.length ? Math.max(...onKey.map((x) => x.setIndex)) + 1 : 0, loggedAt: new Date().toISOString() };
    queueSet(w.id, set);
    setLocal((l) => [...l, set]);
    if (prefs.restTimer && itemSets.length + 1 < item.sets) setRestEnd(Date.now() + item.restSeconds * 1000);
    if (itemSets.length + 1 >= item.sets) setRestEnd(null);
    return true;
  };

  const removeSet = async (s: SetLog) => {
    setLocal((l) => l.filter((x) => x.id !== s.id));
    try {
      await removeLoggedSet(w.id, s.id);
      if (w.sets.some((x) => x.id === s.id)) onView({ ...view, workout: { ...w, sets: w.sets.filter((x) => x.id !== s.id) } });
    } catch (e) {
      setError(e);
    }
  };

  const applyView = (v: TodayView) => {
    onView(v);
    cacheToday(v);
    if (v.workout && idx >= v.workout.items.length) setIdx(Math.max(0, v.workout.items.length - 1));
    setSheet(null);
  };

  const doneAll = itemSets.length >= item.sets;
  const last = idx === w.items.length - 1;
  const next = () => { if (Date.now() - lastLog.current < 800) return; setRestEnd(null); if (last) setSheet('finish'); else setIdx(idx + 1); };
  const resting = restEnd !== null;

  return (
    <div className="player">
      <div className="topbar">
        <button className="xbtn" onClick={() => onExit()} aria-label="Back to Today">✕</button>
        <div className="dots" role="img" aria-label={`Exercise ${idx + 1} of ${w.items.length}`}>
          {w.items.map((i, n) => (
            <span key={i.key} className={n === idx ? 'cur' : allSets.some((s) => s.itemKey === i.key) ? 'done' : ''} />
          ))}
        </div>
        <button className="ghost" onClick={() => setSheet('finish')}>Finish</button>
      </div>
      <SyncNote />

      {resting ? (
        <RestView item={item} sets={itemSets} end={restEnd} onAdd={() => setRestEnd(restEnd + 30_000)} onDone={() => setRestEnd(null)} />
      ) : (
        <>
          <div className="ex-head">
            <div style={{ minWidth: 0 }}>
              {item.rotatedFrom && !item.substitutedFrom && <p className="rot-tag">New this block · in place of {item.rotatedFrom}</p>}
              <h1 className="ex-name">{item.name}</h1>
              <p className="ex-target">
                <span>{item.sets} × {item.durationSeconds ? fmtDur(item.durationSeconds) : `${item.repsMin === item.repsMax ? item.repsMin : `${item.repsMin}–${item.repsMax}`} reps`}{item.perSide ? ' per side' : ''}</span>
                <span className="muted">· rest {fmtRest(item.restSeconds)}</span>
              </p>
            </div>
            <button className="swap-btn" onClick={() => setSheet('swap')} aria-label={`Swap ${item.name}`}>⇄ Swap</button>
          </div>
          {/* Setup and safety cues sit above the picture so the logging panel never covers them (final UX audit H1). */}
          {/* On short phones the picture sits beside the setup line, so the logging panel covers neither (UX audit B5). */}
          <div className="cue-art">
            {(item.setup[0] || item.cues[0]) && <p className="setup-cue">{shortCue(item.setup[0] ?? item.cues[0]!)}</p>}
            <div className="art-tile">
              <ExerciseArt pose={item.pose} targets={overlayTargets(item)} bg={TILE.lilac} layout="row" title={item.alt ? `${item.alt.start}. ${item.alt.finish}` : item.name} />
              {item.pose && <TargetsLabel targets={overlayTargets(item)} />}
            </div>
          </div>
          {item.notes.length > 0 && (
            <div className="cues" role="note" aria-label="Notes for this exercise">
              {item.notes.map((n, k) => <div key={k} className="cue safety"><span aria-hidden="true">!</span><span>{localizeText(n)}</span></div>)}
            </div>
          )}
          <div className="row" style={{ justifyContent: 'space-between', margin: '2px 0 6px' }}>
            <button className="ghost" onClick={() => setSheet('info')}>How to do it</button>
            <button className="ghost" onClick={() => setSheet('pain')}>This hurts</button>
          </div>


          {doneAll ? (
            <div className="dock">
              <div className="setchips" aria-label="Sets">
                {Array.from({ length: Math.max(item.sets, itemSets.length) }, (_, n) => {
                  const s = itemSets[n];
                  return s ? (
                    <button key={s.id} className="setchip done" aria-label={`${describeSet(s, item)}, set ${n + 1}. Tap to remove.`} onClick={() => { if (confirm(`Remove set ${n + 1}?`)) void removeSet(s); }}>
                      {describeSet(s, item, true)}
                    </button>
                  ) : (
                    <span key={n} className={n === itemSets.length ? 'setchip cur' : 'setchip'}>Set {n + 1}</span>
                  );
                })}
              </div>
              <button className="primary" onClick={next}>{last ? 'Finish workout' : `Next: ${w.items[idx + 1]!.name}`}</button>
              <div className="row" style={{ justifyContent: 'space-between', marginTop: 4 }}>
                <button className="ghost" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>Previous</button>
                <button className="ghost" onClick={() => setExtra(true)}>Add a set</button>
              </div>
              {extra && <SetEntry key={`${item.key}-${item.exerciseId}-${itemSets.length}-x`} item={item} last={itemSets.at(-1) ?? null} setNumber={itemSets.length + 1} total={item.sets} onLog={(s) => { const ok = logSet(s); if (ok) setExtra(false); return ok; }} />}
            </div>
          ) : (
            <div className="dock">
              <div className="setchips" aria-label="Sets">
                {Array.from({ length: Math.max(item.sets, itemSets.length) }, (_, n) => {
                  const s = itemSets[n];
                  return s ? (
                    <button key={s.id} className="setchip done" aria-label={`${describeSet(s, item)}, set ${n + 1}. Tap to remove.`} onClick={() => { if (confirm(`Remove set ${n + 1}?`)) void removeSet(s); }}>
                      {describeSet(s, item, true)}
                    </button>
                  ) : (
                    <span key={n} className={n === itemSets.length ? 'setchip cur' : 'setchip'}>Set {n + 1}</span>
                  );
                })}
              </div>
              {before.length > 0 && <p className="muted small" style={{ margin: '0 0 6px' }}>{before.length} {before.length === 1 ? 'set' : 'sets'} done on {item.earlierNames[before[0]!.exerciseId] ?? 'the earlier exercise'} before the change.</p>}
              <SetEntry key={`${item.key}-${item.exerciseId}-${itemSets.length}`} item={item} last={itemSets.at(-1) ?? null} setNumber={itemSets.length + 1} total={item.sets} onLog={logSet} />
              <div className="row" style={{ justifyContent: 'space-between', marginTop: 4, alignItems: 'center' }}>
                <button className="ghost" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>Previous</button>
                {itemSets.length > 0 && <RestButton since={itemSets.at(-1)!.loggedAt} seconds={item.restSeconds} onStart={() => setRestEnd(Date.now() + item.restSeconds * 1000)} />}
                <button className="ghost" onClick={next} aria-label={last ? 'Finish' : 'Skip to next'}>{last ? 'Finish' : 'Skip'}</button>
              </div>
            </div>
          )}
        </>
      )}
      <ErrorNote error={error} />

      {sheet === 'info' && (
        <Sheet onClose={() => setSheet(null)}>
          <h2 style={{ marginTop: 0 }}>How to do it</h2>
          <h3>Setup</h3>
          <ol>{item.setup.map((s, n) => <li key={n}>{s}</li>)}</ol>
          {item.cues.length > 0 && (<><h3>Form</h3><ul>{item.cues.map((c, n) => <li key={n}>{c}</li>)}</ul></>)}
          {item.rirTarget !== null && <p className="muted small">Stop each set with about {item.rirTarget} good reps left in the tank.</p>}
          {item.alt && <p className="muted small">Start: {item.alt.start}<br />Finish: {item.alt.finish}</p>}
          {item.youtubeUrl && <p><a href={item.youtubeUrl} target="_blank" rel="noreferrer">Watch a video</a></p>}
          <button className="full" onClick={() => setSheet(null)}>Close</button>
        </Sheet>
      )}
      {sheet === 'swap' && <SwapSheet view={view} item={item} mode="swap" onClose={() => setSheet(null)} onView={applyView} />}
      {sheet === 'pain' && <SwapSheet view={view} item={item} mode="pain" onClose={() => setSheet(null)} onView={applyView} />}
      {sheet === 'finish' && (
        <FinishSheet
          workoutId={w.id}
          complete={w.items.every((i) => allSets.some((s) => s.itemKey === i.key))}
          nothing={allSets.length === 0}
          onClose={() => setSheet(null)}
          onDone={() => { setRestEnd(null); onExit(true); }}
        />
      )}
    </div>
  );
}

/** First sentence of a cue, kept short for the main screen. */
function shortCue(text: string) {
  const first = text.split(/(?<=[.!?])\s/)[0]!.trim();
  return first.length > 90 ? `${first.slice(0, 87).trimEnd()}…` : first;
}

function SetEntry({ item, last: prev, setNumber, total, onLog }: { item: WorkoutItem; last: SetLog | null; setNumber: number; total: number; onLog: (s: Omit<SetLog, 'id' | 'itemKey' | 'exerciseId' | 'setIndex' | 'loggedAt'>) => boolean }) {
  // A set logged before a swap belongs to another exercise: start from this one's own dose.
  const last = prev && prev.exerciseId === item.exerciseId ? prev : null;
  const timed = item.durationSeconds !== null;
  // Cardio is entered in whole minutes; short holds stay in seconds.
  const mins = timed && (item.durationSeconds ?? 0) >= 120;
  // Start mid-range, not at the top: the last set's reps once there is one (final UX audit M1).
  const [reps, setReps] = useState<number | null>(last?.reps ?? (item.repsMin !== null && item.repsMax !== null ? Math.round((item.repsMin + item.repsMax) / 2) : item.repsMax ?? item.repsMin));
  const [load, setLoad] = useState<number | null>(last?.loadKg ?? item.suggestedLoadKg);
  const [band, setBand] = useState<string>(last?.bandLevel ?? item.suggestedBandLevel ?? '');
  const [secs, setSecs] = useState<number | null>(last?.durationSeconds ?? item.durationSeconds);
  const kg = item.loadType === 'external_kg' || item.loadType === 'machine_kg' || item.loadType === 'assisted_kg';
  const over = setNumber > total;
  // One log per tap: a double tap fires twice before this form is replaced.
  const sent = useRef(false);
  const kgVal = load ?? 0;
  const problem = timed
    ? (!secs || secs < 1 || secs > 7200 || !Number.isInteger(secs) ? 'Seconds: 1 to 7200' : null)
    : reps === null || reps < 1 || reps > 200 || !Number.isInteger(reps) ? 'Reps: 1 to 200' : null;
  const tooHeavy = kg && kgVal > MAX_LOAD_KG + 0.001 ? `Weight: up to ${loadUnit() === 'lb' ? `${Math.floor(MAX_LOAD_KG * 2.20462)} lb` : `${MAX_LOAD_KG} kg`}` : null;
  const badMsg = problem ?? (kgVal < 0 ? 'Weight can’t be below 0' : tooHeavy);
  const badNumbers = badMsg !== null;
  // A big jump over the last set or the suggestion is usually a typo (an extra digit, or kg typed as lb).
  const ref = last?.loadKg ?? item.suggestedLoadKg ?? null;
  const bigJump = kg && load !== null && (ref !== null && ref > 0 ? load > ref * 1.5 && load - ref >= 10 : load > FIRST_SET_CHECK_KG);
  // Weight is optional (WRK-01): a set logs with reps alone; a quiet hint says what the weight adds.
  const noLoad = (item.loadType === 'external_kg' || item.loadType === 'machine_kg') && (load === null || load <= 0);
  return (
    <>
      <div className="inputs">
        {kg && (
          <div>
            <div className="lbl">{item.loadType === 'assisted_kg' ? 'Assist' : 'Weight'} {loadUnit()}{item.loadType === 'external_kg' && /dumbbell/i.test(item.name) ? ' per dumbbell' : ''}</div>
            <Stepper value={load === null ? null : toShown(load)} onChange={(v) => setLoad(fromShown(v))} step={loadStep(item.loadType === 'machine_kg')} label={loadUnit() === 'lb' ? 'pounds' : 'kilograms'} />
          </div>
        )}
        {item.loadType === 'band_level' && (
          <div>
            <div className="lbl">Band</div>
            <div className="band-pick" role="group" aria-label="Band level">
              {[...new Set(['light', 'medium', 'heavy', ...(band ? [band] : [])])].map((b) => (
                <button key={b} type="button" className={`chip ${band === b ? 'on' : ''}`} aria-pressed={band === b} onClick={() => setBand(band === b ? '' : b)}>{b[0]!.toUpperCase() + b.slice(1)}</button>
              ))}
            </div>
          </div>
        )}
        <div style={kg || item.loadType === 'band_level' ? undefined : { gridColumn: '1 / -1' }}>
          <div className="lbl">{mins ? 'Minutes' : timed ? 'Seconds' : 'Reps'}</div>
          {mins
            ? <Stepper value={secs === null ? null : Math.round(secs / 60)} onChange={(v) => setSecs(v === null ? null : v * 60)} step={1} label="minutes" />
            : timed ? <Stepper value={secs} onChange={setSecs} step={5} label="seconds" /> : <Stepper value={reps} onChange={setReps} step={1} label="reps" />}
        </div>
      </div>
      <button
        className="primary"
        disabled={badNumbers}
        onClick={() => { if (sent.current) return; if (bigJump && !confirm(ref ? `${fmtLoadShown(load!)} is a big jump from ${fmtLoadShown(ref)}. Log it?` : `${fmtLoadShown(load!)} is very heavy. Log it?`)) return; sent.current = onLog({ reps: timed ? null : reps, loadKg: kg && !noLoad ? load : null, bandLevel: item.loadType === 'band_level' ? band || null : null, durationSeconds: timed ? secs : null, rir: null }); }}
      >
        {badNumbers ? badMsg : over ? `Log extra set` : `Log set ${setNumber} of ${total}`}
      </button>
      {noLoad && !badNumbers && <p className="muted small load-hint">Add the weight to track your strength. Optional.</p>}
    </>
  );
}

const MAX_LOAD_KG = 500;
/** With nothing to compare against, a first set this heavy is checked once: it's usually a typo. */
const FIRST_SET_CHECK_KG = 150;
const fmtLoadShown = (kg: number) => `${Math.round(toShown(kg) * 10) / 10} ${loadUnit()}`;

const R = 104;
const CIRC = 2 * Math.PI * R;

/** Rest between sets: the exercise stays in view, one big quiet ring, the user decides when to go. */
function RestView({ item, sets, end, onAdd, onDone }: { item: WorkoutItem; sets: SetLog[]; end: number; onAdd: () => void; onDone: () => void }) {
  const now = useNow();
  const [paused, setPaused] = useState<number | null>(null);
  const [shift, setShift] = useState(0);
  const effEnd = end + shift + (paused !== null ? now - paused : 0);
  const left = Math.max(0, Math.ceil((effEnd - now) / 1000));
  const [buzzed, setBuzzed] = useState(false);
  if (left <= 0 && !buzzed) {
    setBuzzed(true);
    if (prefs.vibrate && 'vibrate' in navigator) navigator.vibrate(200);
  }
  const frac = left / Math.max(left, item.restSeconds, 1);
  const togglePause = () => {
    if (paused === null) setPaused(now);
    else { setShift(shift + (now - paused)); setPaused(null); }
  };
  return (
    <div className="rest">
      <div className="ctx">
        <div className="thumb"><ExerciseArt pose={item.pose} bg={TILE.lilac} frame="finish" title={item.name} /></div>
        <div>
          <div className="eyebrow">Resting · next is set {sets.length + 1} of {item.sets}</div>
          <h1 className="rest-name">{item.name}</h1>
          <div className="muted small">{sets.map((s) => describeSet(s, item, true)).join('  ·  ')}</div>
        </div>
      </div>
      <div className="ring-wrap">
        <div style={{ position: 'relative', width: 240, height: 240 }} role="timer" aria-live="off" aria-label={left > 0 ? `${left} seconds of rest left` : 'Rest done'}>
          <svg viewBox="0 0 240 240" width="240" height="240" aria-hidden="true">
            <circle cx="120" cy="120" r={R} fill="none" stroke="var(--lilac)" strokeWidth="14" />
            <circle cx="120" cy="120" r={R} fill="none" stroke="var(--plum)" strokeWidth="14" strokeLinecap="round"
              strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - frac)} transform="rotate(-90 120 120)" style={{ transition: 'stroke-dashoffset 1s linear' }} />
          </svg>
          <div className="ring-label">
            <div className="t">{fmtClock(left)}</div>
            <div className="muted small">{left > 0 ? (paused !== null ? 'Paused' : 'Rest') : 'Ready when you are'}</div>
          </div>
        </div>
      </div>
      <div className="bento2" style={{ marginTop: 6 }}>
        <button onClick={onAdd}>+30s</button>
        <button onClick={togglePause} disabled={left <= 0}>{paused !== null ? 'Resume' : 'Pause'}</button>
      </div>
      <div style={{ marginTop: 10 }}><button className="primary" onClick={onDone}>Start set {sets.length + 1}</button></div>
    </div>
  );
}

type SwapReason = 'today' | 'missing' | 'dislike';

function SwapSheet({ view, item, mode, onClose, onView }: { view: TodayView; item: WorkoutItem; mode: 'swap' | 'pain'; onClose: () => void; onView: (v: TodayView) => void }) {
  const [options, setOptions] = useState<Option[] | null>(null);
  const [uses, setUses] = useState<EquipmentId[]>([]);
  const [setting, setSetting] = useState<'gym' | 'home'>('gym');
  const [reason, setReason] = useState<SwapReason | null>(mode === 'pain' ? 'today' : null);
  const [missing, setMissing] = useState<EquipmentId[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const w = view.workout!;
  const missingKey = missing.join(',');
  useEffect(() => {
    const path = mode === 'swap' ? 'swap-options' : 'pain-options';
    const q = mode === 'swap' && reason === 'missing' && missingKey ? `&missing=${encodeURIComponent(missingKey)}` : mode === 'swap' && reason === 'today' ? '&busy=1' : '';
    setOptions(null);
    api<{ options: Option[]; uses?: EquipmentId[]; setting?: 'gym' | 'home' }>('GET', `/me/days/${view.localDate}/${path}?itemKey=${encodeURIComponent(item.key)}${q}`)
      .then((r) => {
        setOptions(r.options);
        if (r.uses && !q) { setUses(r.uses); if (r.uses.length === 1) setMissing((m) => (m.length ? m : r.uses!)); }
        if (r.setting) setSetting(r.setting);
      })
      .catch((e) => { setError(e); setOptions([]); });
  }, [mode, view.localDate, item.key, reason === 'missing' ? missingKey : reason === 'today' ? 'busy' : '']); // eslint-disable-line react-hooks/exhaustive-deps

  const [picked, setPicked] = useState<string | null>(null);
  const choose = async (exerciseId: string | null) => {
    setPicked(exerciseId ?? 'skip');
    setBusy(true);
    try {
      if (mode === 'swap' && reason === 'dislike') await api('POST', '/me/hidden', { exerciseId: item.exerciseId });
      const v = mode === 'swap'
        ? await api<TodayView>('POST', `/me/days/${view.localDate}/swap`, { itemKey: item.key, exerciseId, expectedRevision: w.revision, ...(reason === 'missing' && missing.length ? { removeEquipment: missing } : {}) })
        : await api<TodayView>('POST', `/me/days/${view.localDate}/pain`, { itemKey: item.key, action: exerciseId ? 'replace' : 'remove', replacementId: exerciseId ?? undefined, expectedRevision: w.revision });
      onView(v);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const reasonBtn = (r: SwapReason, icon: React.ReactNode, title: string, sub: string) => (
    <button key={r} type="button" className={`pick wide ${reason === r ? 'on' : ''}`} aria-pressed={reason === r} onClick={() => setReason(r)}>
      {icon}<span className="wide-text"><b>{title}</b><span className="small muted">{sub}</span></span>
    </button>
  );
  const place = setting === 'home' ? 'home' : 'the gym';

  return (
    <Sheet onClose={onClose}>
      {mode === 'pain' ? (
        <>
          <h2 style={{ marginTop: 0 }}>Stop {item.name}</h2>
          <p>Stop this exercise now. It and similar movements stay out of your plan until you tap “It’s better” in Settings.</p>
          <p className="note">If pain is sharp, spreading, or doesn’t settle with rest, stop training and get it checked.</p>
        </>
      ) : (
        <>
          <h2 style={{ marginTop: 0 }}>Swap {item.name}</h2>
          {!reason && <p className="muted small" style={{ marginTop: -4 }}>{options === null && !error ? 'One moment…' : 'Why are you swapping?'}</p>}
          {(options !== null || reason) && (!reason || reason === 'today') && reasonBtn('today', <ClockPicto minutes={30} size={40} />, 'Unavailable today', 'Busy or broken. Just for today.')}
          {(options !== null || reason) && uses.length > 0 && (!reason || reason === 'missing') && reasonBtn('missing', <EquipPicto id={uses[0]!} size={40} />, 'I don’t have this equipment', `Remembered for ${place}.`)}
          {(options !== null || reason) && (!reason || reason === 'dislike') && reasonBtn('dislike', <LimitPicto code="none" size={40} />, 'I’d rather not do it', 'We won’t suggest it again.')}
          {reason && <button type="button" className="ghost" style={{ paddingLeft: 0 }} onClick={() => setReason(null)}>‹ Other reason</button>}
          {reason === 'missing' && uses.length > 1 && (
            <>
              <p className="small" style={{ margin: '6px 0' }}><b>Which don’t you have?</b></p>
              <div className="pick-grid four">
                {uses.map((id) => {
                  const on = missing.includes(id);
                  return (
                    <label key={id} className={`pick xs ${on ? 'on' : ''}`}>
                      <input type="checkbox" checked={on} onChange={() => setMissing(on ? missing.filter((x) => x !== id) : [...missing, id])} />
                      <EquipPicto id={id} size={36} /><span>{humanize(id)}</span>
                    </label>
                  );
                })}
              </div>
            </>
          )}
          {reason === 'missing' && missing.length > 0 && <p className="note-soft small">{missing.map(humanize).join(', ')} will be removed from your {setting} equipment. Future workouts won’t use {missing.length > 1 ? 'them' : 'it'}.</p>}
        </>
      )}
      {(mode === 'pain' || (reason && (reason !== 'missing' || missing.length > 0))) && (
        <>
          {mode === 'swap' && <h3 style={{ margin: '14px 0 6px' }}>Do this instead</h3>}
          {!options && <p className="muted">Finding options…</p>}
          <div className="stack">
            {options?.map((o) => (
              <button key={o.id} type="button" className="swap-opt" disabled={busy} onClick={() => void choose(o.id)}>
                <span className="swap-art">
                  {o.pose ? <ExerciseArt pose={o.pose} title={o.name} bg={TILE.lilac} frame="finish" labels={false} /> : <EquipPicto id={(o.equipment.flat().find((x) => x !== 'bodyweight' && x !== 'floor_mat') ?? 'bodyweight') as EquipmentId} size={52} />}
                </span>
                <span className="swap-text">
                  <b>{mode === 'pain' ? 'Replace with ' : ''}{o.name}</b>{o.status !== 'approved' && <span className="pill warn" style={{ marginLeft: 6 }}>not reviewed</span>}
                  {busy && picked === o.id ? <span className="small" role="status"><b>{mode === 'pain' ? 'Replacing…' : 'Swapping…'}</b></span> : (o.why ?? o.cues[0]) && <span className="muted small">{o.why ?? o.cues[0]}</span>}
                </span>
              </button>
            ))}
          </div>
          {options?.length === 0 && mode === 'swap' && <p className="muted">No suitable swap available here.</p>}
        </>
      )}
      {mode === 'pain' && <button className="danger full" disabled={busy} onClick={() => void choose(null)}>{busy && picked === 'skip' ? 'Skipping…' : 'Skip it for now'}</button>}
      <ErrorNote error={error} />
      <button className="ghost full" onClick={onClose}>Cancel</button>
    </Sheet>
  );
}

function FinishSheet({ workoutId, complete, nothing, onClose, onDone }: { workoutId: string; complete: boolean; nothing: boolean; onClose: () => void; onDone: () => void }) {
  const [effort, setEffort] = useState<'easy' | 'about_right' | 'too_hard' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const finish = async () => {
    setBusy(true);
    try {
      await finishWorkout(workoutId, { status: complete ? 'completed' : 'partial', effort });
      onDone();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };
  return (
    <Sheet onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>{complete ? 'Finish workout' : nothing ? 'End without logging?' : 'Finish early?'}</h2>
      {nothing
        ? <p className="muted">Nothing is logged yet, so today is saved as <b>skipped</b> and your next session picks up this workout. Started by mistake? Close this, go back to Today and use <b>Cancel workout</b>.</p>
        : !complete && <p className="muted">Some exercises have no sets logged. That’s fine — it’s saved as <b>Partly done</b>, and it still counts.</p>}
      {!nothing && <>
        <label id="finish-effort">How did it feel?</label>
        <Chips label="How did it feel?" value={effort} onChange={setEffort} options={[{ value: 'easy', label: 'Easy' }, { value: 'about_right', label: 'About right' }, { value: 'too_hard', label: 'Too hard' }]} />
      </>}
      <ErrorNote error={error} />
      <div style={{ marginTop: 16 }}><button className="primary" disabled={busy} onClick={finish}>{nothing ? 'Save as skipped' : 'Save workout'}</button></div>
      <button className="ghost full" onClick={onClose}>Keep going</button>
    </Sheet>
  );
}

/** The chip text ("12 kg × 10"); the long form adds what the chip can't show, for screen readers. */
function describeSet(s: SetLog, item: WorkoutItem, short = false) {
  const text = fmtSet(s);
  if (short) return text;
  return item.loadType === 'assisted_kg' && s.loadKg ? `${text}, assistance weight` : text;
}
const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const fmtRest = (s: number) => (s >= 60 && s % 60 === 0 ? `${s / 60}\u00a0min` : s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}\u00a0min` : `${s}\u00a0s`);

/** Quiet note while logged sets are only on this phone. */
function SyncNote() {
  const [n, setN] = useState(pendingCount());
  useEffect(() => {
    const upd = () => setN(pendingCount());
    window.addEventListener('rr-sync', upd);
    window.addEventListener('online', upd);
    window.addEventListener('offline', upd);
    const t = setInterval(upd, 3000);
    return () => { window.removeEventListener('rr-sync', upd); window.removeEventListener('online', upd); window.removeEventListener('offline', upd); clearInterval(t); };
  }, []);
  if (!n) return null;
  const what = n === 1 ? '1 change' : `${n} changes`;
  return <p className="sync-note" role="status">{navigator.onLine ? `Saving ${what}…` : `${what} saved on this phone · will sync when online`}</p>;
}

/**
 * Quiet, user-started rest. The button names the countdown it starts ("Start rest 2:00"); the time
 * since the last set is a separate, muted line so it doesn't read as a running timer (final UX audit M3).
 */
function RestButton({ since, seconds, onStart }: { since: string; seconds: number; onStart: () => void }) {
  const now = useNow(true);
  const ago = Math.max(0, Math.floor((now - Date.parse(since)) / 1000));
  return (
    <button className="rest-btn" onClick={onStart}>
      <span className="rest-ico" aria-hidden>⏱</span>
      <span className="rest-txt"><b>Start rest {fmtClock(seconds)}</b><span className="muted small rest-ago">last set {fmtClock(ago)} ago</span></span>
    </button>
  );
}
