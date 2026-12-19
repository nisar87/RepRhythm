import { useMemo, useState } from 'react';
import type { SetLog, TodayView, WorkoutItem } from '@reprhythm/contracts';
import { renderPair } from '@reprhythm/mannequin';
import { api, dropQueuedSet, newSetId, pendingSets, prefs, queueSet } from '../api.js';
import { Chips, ErrorNote, Sheet, Stepper, useNow } from '../ui.js';

interface Option { id: string; name: string; cues: string[]; alt: { start: string; finish: string } | null; status: string }

const REST_KEY = 'rr.restEnd';

export function Player({ view, onView, onExit }: { view: TodayView; onView: (v: TodayView) => void; onExit: () => void }) {
  const w = view.workout!;
  const [idx, setIdx] = useState(() => {
    const done = new Set(w.sets.map((s) => s.itemKey));
    const first = w.items.findIndex((i) => !done.has(i.key) || w.sets.filter((s) => s.itemKey === i.key).length < i.sets);
    return first < 0 ? 0 : first;
  });
  const [local, setLocal] = useState<SetLog[]>(() => pendingSets(w.id));
  const [restEnd, setRestEndState] = useState<number | null>(() => Number(localStorage.getItem(REST_KEY)) || null);
  const [sheet, setSheet] = useState<null | 'swap' | 'pain' | 'finish' | 'info'>(null);
  const [error, setError] = useState<unknown>(null);

  const setRestEnd = (t: number | null) => {
    if (t) localStorage.setItem(REST_KEY, String(t));
    else localStorage.removeItem(REST_KEY);
    setRestEndState(t);
  };

  const allSets = useMemo(() => {
    const ids = new Set(w.sets.map((s) => s.id));
    return [...w.sets, ...local.filter((s) => !ids.has(s.id))];
  }, [w.sets, local]);

  const item = w.items[idx];
  if (!item) return null;
  const itemSets = allSets.filter((s) => s.itemKey === item.key).sort((a, b) => a.setIndex - b.setIndex);
  const totalDone = w.items.filter((i) => allSets.some((s) => s.itemKey === i.key)).length;

  const logSet = (s: Omit<SetLog, 'id' | 'itemKey' | 'exerciseId' | 'setIndex' | 'loggedAt'>) => {
    const set: SetLog = { ...s, id: newSetId(), itemKey: item.key, exerciseId: item.exerciseId, setIndex: itemSets.length, loggedAt: new Date().toISOString() };
    queueSet(w.id, set);
    setLocal((l) => [...l, set]);
    if (prefs.restTimer && itemSets.length + 1 < item.sets) setRestEnd(Date.now() + item.restSeconds * 1000);
    if (itemSets.length + 1 >= item.sets) setRestEnd(null);
  };

  const removeSet = async (s: SetLog) => {
    dropQueuedSet(s.id);
    setLocal((l) => l.filter((x) => x.id !== s.id));
    if (w.sets.some((x) => x.id === s.id)) {
      try {
        await api('DELETE', `/me/workouts/${w.id}/sets/${s.id}`);
        onView({ ...view, workout: { ...w, sets: w.sets.filter((x) => x.id !== s.id) } });
      } catch (e) {
        setError(e);
      }
    }
  };

  const applyView = (v: TodayView) => {
    onView(v);
    if (v.workout && idx >= v.workout.items.length) setIdx(Math.max(0, v.workout.items.length - 1));
    setSheet(null);
  };

  return (
    <div>
      <div className="spread">
        <button className="ghost" onClick={onExit}>‹ Today</button>
        <span className="muted small">{idx + 1} / {w.items.length}</span>
        <button className="ghost" onClick={() => setSheet('finish')}>Finish</button>
      </div>
      <div className="progress"><div style={{ width: `${(totalDone / w.items.length) * 100}%` }} /></div>

      {restEnd && <RestTimer end={restEnd} onAdd={() => setRestEnd(restEnd + 30_000)} onStop={() => setRestEnd(null)} />}

      <h1>{item.name}</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        {item.sets} sets × {item.durationSeconds ? `${item.durationSeconds}s` : `${item.repsMin}–${item.repsMax} reps`}
        {item.rirTarget !== null ? ` · stop ~${item.rirTarget} reps before failure` : ''} · rest {fmtRest(item.restSeconds)}
      </p>

      <Visual item={item} />

      <ul style={{ paddingLeft: 20 }}>
        {item.cues.map((c, n) => <li key={n}>{c}</li>)}
      </ul>
      {item.notes.map((n, k) => <p key={k} className="muted small">{n}</p>)}
      <button className="ghost" onClick={() => setSheet('info')}>How to set up</button>

      <div className="sets">
        {itemSets.map((s) => (
          <div key={s.id} className="set done">
            <span>Set {s.setIndex + 1}: {describeSet(s, item)}</span>
            <button className="ghost" aria-label="Remove set" onClick={() => void removeSet(s)}>✕</button>
          </div>
        ))}
      </div>

      <SetEntry key={`${item.key}-${itemSets.length}`} item={item} last={itemSets.at(-1) ?? null} setNumber={itemSets.length + 1} onLog={logSet} />

      <div className="row" style={{ marginTop: 12 }}>
        <button className="full" disabled={idx === 0} onClick={() => setIdx(idx - 1)}>Previous</button>
        {idx < w.items.length - 1 ? (
          <button className="full" onClick={() => { setIdx(idx + 1); setRestEnd(null); }}>Next exercise</button>
        ) : (
          <button className="full" onClick={() => setSheet('finish')}>Finish workout</button>
        )}
      </div>
      <div className="row" style={{ marginTop: 8, justifyContent: 'space-between' }}>
        <button className="ghost" onClick={() => setSheet('swap')}>Swap exercise</button>
        <button className="ghost" style={{ color: 'var(--danger)' }} onClick={() => setSheet('pain')}>This hurts</button>
      </div>
      <ErrorNote error={error} />

      {sheet === 'info' && (
        <Sheet onClose={() => setSheet(null)}>
          <h2 style={{ marginTop: 0 }}>Setup</h2>
          <ol>{item.setup.map((s, n) => <li key={n}>{s}</li>)}</ol>
          {item.alt && <p className="muted small">Start: {item.alt.start}<br />Finish: {item.alt.finish}</p>}
          {item.youtubeUrl && <a href={item.youtubeUrl} target="_blank" rel="noreferrer">Watch a video</a>}
          <button className="full" onClick={() => setSheet(null)}>Close</button>
        </Sheet>
      )}
      {sheet === 'swap' && <SwapSheet view={view} item={item} mode="swap" onClose={() => setSheet(null)} onView={applyView} />}
      {sheet === 'pain' && <SwapSheet view={view} item={item} mode="pain" onClose={() => setSheet(null)} onView={applyView} />}
      {sheet === 'finish' && (
        <FinishSheet
          workoutId={w.id}
          complete={w.items.every((i) => allSets.some((s) => s.itemKey === i.key))}
          onClose={() => setSheet(null)}
          onDone={() => { setRestEnd(null); onExit(); }}
        />
      )}
    </div>
  );
}

function Visual({ item }: { item: WorkoutItem }) {
  const svg = useMemo(() => {
    if (!item.pose) return null;
    try {
      return renderPair(item.pose, { layout: 'auto', theme: 'light' });
    } catch {
      return null;
    }
  }, [item.pose]);
  if (svg) return <div className="figure" role="img" aria-label={item.alt ? `${item.alt.start}. ${item.alt.finish}` : item.name} dangerouslySetInnerHTML={{ __html: svg }} />;
  if (item.alt) {
    return (
      <div className="alt">
        <div><b>Start:</b> {item.alt.start}</div>
        <div style={{ marginTop: 6 }}><b>Finish:</b> {item.alt.finish}</div>
      </div>
    );
  }
  return null;
}

function SetEntry({ item, last, setNumber, onLog }: { item: WorkoutItem; last: SetLog | null; setNumber: number; onLog: (s: Omit<SetLog, 'id' | 'itemKey' | 'exerciseId' | 'setIndex' | 'loggedAt'>) => void }) {
  const timed = item.durationSeconds !== null;
  const [reps, setReps] = useState<number | null>(last?.reps ?? item.repsMax);
  const [load, setLoad] = useState<number | null>(last?.loadKg ?? item.suggestedLoadKg);
  const [band, setBand] = useState<string>(last?.bandLevel ?? item.suggestedBandLevel ?? '');
  const [secs, setSecs] = useState<number | null>(last?.durationSeconds ?? item.durationSeconds);
  const kg = item.loadType === 'external_kg' || item.loadType === 'machine_kg' || item.loadType === 'assisted_kg';
  const over = setNumber > item.sets;
  return (
    <div className="card">
      <div className="spread"><b>Set {setNumber}{over ? ' (extra)' : ''}</b>{item.suggestedLoadKg !== null && setNumber === 1 && <span className="muted small">suggested {item.suggestedLoadKg} kg</span>}</div>
      {timed ? (
        <>
          <label>Seconds</label>
          <Stepper value={secs} onChange={setSecs} step={5} label="seconds" />
        </>
      ) : (
        <>
          <label>Reps</label>
          <Stepper value={reps} onChange={setReps} step={1} label="reps" />
        </>
      )}
      {kg && (
        <>
          <label>{item.loadType === 'assisted_kg' ? 'Assistance (kg)' : 'Weight (kg)'}</label>
          <Stepper value={load} onChange={setLoad} step={item.loadType === 'machine_kg' ? 5 : 2.5} label="kilograms" />
        </>
      )}
      {item.loadType === 'band_level' && (
        <>
          <label>Band</label>
          <input value={band} maxLength={24} onChange={(e) => setBand(e.target.value)} placeholder="e.g. medium" />
        </>
      )}
      <div style={{ marginTop: 12 }}>
        <button
          className="primary"
          disabled={timed ? !secs : reps === null}
          onClick={() => onLog({ reps: timed ? null : reps, loadKg: kg ? load : null, bandLevel: item.loadType === 'band_level' ? band || null : null, durationSeconds: timed ? secs : null, rir: null })}
        >
          Log set
        </button>
      </div>
    </div>
  );
}

function RestTimer({ end, onAdd, onStop }: { end: number; onAdd: () => void; onStop: () => void }) {
  const now = useNow();
  const left = Math.round((end - now) / 1000);
  const [buzzed, setBuzzed] = useState(false);
  if (left <= 0 && !buzzed) {
    setBuzzed(true);
    if (prefs.vibrate && 'vibrate' in navigator) navigator.vibrate(200);
  }
  return (
    <div className={`timer ${left <= 0 ? 'over' : ''}`} role="timer" aria-live="off">
      <div>
        <div className="small">{left > 0 ? 'Rest' : 'Rest done'}</div>
        <div className="t">{left > 0 ? fmtClock(left) : `+${fmtClock(-left)}`}</div>
      </div>
      <div className="row">
        <button onClick={onAdd}>+30s</button>
        <button onClick={onStop}>{left > 0 ? 'Skip' : 'Close'}</button>
      </div>
    </div>
  );
}

function SwapSheet({ view, item, mode, onClose, onView }: { view: TodayView; item: WorkoutItem; mode: 'swap' | 'pain'; onClose: () => void; onView: (v: TodayView) => void }) {
  const [options, setOptions] = useState<Option[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const w = view.workout!;
  useMemo(() => {
    const path = mode === 'swap' ? 'swap-options' : 'pain-options';
    api<{ options: Option[] }>('GET', `/me/days/${view.localDate}/${path}?itemKey=${encodeURIComponent(item.key)}`)
      .then((r) => setOptions(r.options))
      .catch((e) => { setError(e); setOptions([]); });
  }, [mode, view.localDate, item.key]);

  const choose = async (exerciseId: string | null) => {
    setBusy(true);
    try {
      const v = mode === 'swap'
        ? await api<TodayView>('POST', `/me/days/${view.localDate}/swap`, { itemKey: item.key, exerciseId, expectedRevision: w.revision })
        : await api<TodayView>('POST', `/me/days/${view.localDate}/pain`, { itemKey: item.key, action: exerciseId ? 'replace' : 'remove', replacementId: exerciseId ?? undefined, expectedRevision: w.revision });
      onView(v);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={onClose}>
      {mode === 'pain' ? (
        <>
          <h2 style={{ marginTop: 0 }}>Stop {item.name}</h2>
          <p>Stop this exercise now. We’ll keep it and similar movements out of your plan until you mark the pain as resolved in Settings.</p>
          <p className="note">If pain is sharp, spreading, or doesn’t settle with rest, stop training and get it checked.</p>
        </>
      ) : (
        <>
          <h2 style={{ marginTop: 0 }}>Swap {item.name}</h2>
          <p className="muted small">Options that fit your equipment and restrictions.</p>
        </>
      )}
      {!options && <p className="muted">Finding options…</p>}
      {options?.map((o) => (
        <button key={o.id} className="full" style={{ textAlign: 'left', marginBottom: 8 }} disabled={busy} onClick={() => void choose(o.id)}>
          <b>{mode === 'pain' ? 'Replace with ' : ''}{o.name}</b>{o.status !== 'approved' && <span className="pill warn" style={{ marginLeft: 6 }}>not reviewed</span>}
          {o.cues[0] && <div className="muted small">{o.cues[0]}</div>}
        </button>
      ))}
      {options?.length === 0 && mode === 'swap' && <p className="muted">No suitable swap available here.</p>}
      {mode === 'pain' && <button className="danger full" disabled={busy} onClick={() => void choose(null)}>Stop and skip it today</button>}
      <ErrorNote error={error} />
      <button className="ghost full" onClick={onClose}>Cancel</button>
    </Sheet>
  );
}

function FinishSheet({ workoutId, complete, onClose, onDone }: { workoutId: string; complete: boolean; onClose: () => void; onDone: () => void }) {
  const [effort, setEffort] = useState<'easy' | 'about_right' | 'too_hard' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const finish = async () => {
    setBusy(true);
    try {
      await api('POST', `/me/workouts/${workoutId}/finish`, { status: complete ? 'completed' : 'partial', effort });
      onDone();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };
  return (
    <Sheet onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>{complete ? 'Finish workout' : 'Finish early?'}</h2>
      {!complete && <p className="muted">Some exercises have no sets logged. That’s fine — we’ll save it as a partial workout.</p>}
      <label>How did it feel?</label>
      <Chips value={effort} onChange={setEffort} options={[{ value: 'easy', label: 'Easy' }, { value: 'about_right', label: 'About right' }, { value: 'too_hard', label: 'Too hard' }]} />
      <ErrorNote error={error} />
      <div style={{ marginTop: 16 }}><button className="primary" disabled={busy} onClick={finish}>Save workout</button></div>
      <button className="ghost full" onClick={onClose}>Keep going</button>
    </Sheet>
  );
}

function describeSet(s: SetLog, item: WorkoutItem) {
  const parts: string[] = [];
  if (s.durationSeconds !== null) parts.push(`${s.durationSeconds}s`);
  if (s.reps !== null) parts.push(`${s.reps} reps`);
  if (s.loadKg !== null) parts.push(`${item.loadType === 'assisted_kg' ? 'assist ' : ''}${s.loadKg} kg`);
  if (s.bandLevel) parts.push(`${s.bandLevel} band`);
  return parts.join(' · ');
}
const fmtClock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const fmtRest = (s: number) => (s >= 60 ? `${Math.round((s / 60) * 10) / 10} min` : `${s}s`);
