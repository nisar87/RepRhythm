import type { SetLog, TodayView } from '@reprhythm/contracts';
import { KEYS, beginSession, currentAccount, endSession, migrateLocal, wipePrivate } from './local.js';

const TOKEN_KEY = KEYS.token;
const OUTBOX_KEY = KEYS.outbox;
migrateLocal();

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export const getToken = () => localStorage.getItem(TOKEN_KEY);
/** Starts a session for `account` (see local.ts): another account's data on this phone is wiped first. */
export const setSession = (token: string, account: string) => beginSession(token, account);

/** Removes everything private this app stored on the device; device preferences stay. */
export function clearDevice() {
  wipePrivate();
}

let onSignedOut: (() => void) | null = null;
export const setSignedOutHandler = (fn: () => void) => (onSignedOut = fn);

/**
 * How long a request may stall before it is treated as offline (perf audit F3). Writes get longer:
 * queued ones are retried with the same id, and a few (profile saves, review) do more work.
 */
export const API_TIMEOUT_MS = 15_000;
export const API_WRITE_TIMEOUT_MS = 30_000;
/** A signal that aborts after `ms`, where the browser supports it. */
const timeoutSignal = (ms: number): AbortSignal | undefined =>
  typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(ms) : undefined;
export const OFFLINE_MESSAGE = 'You’re offline. This needs a connection.';

export async function api<T = unknown>(method: string, path: string, body?: unknown, opts: { timeoutMs?: number } = {}): Promise<T> {
  const token = getToken();
  let res: Response;
  let json: { error?: { code: string; message: string } } | null;
  try {
    // A connection that is up but passes no data never rejects on its own: give up after a while
    // so the offline paths (the saved Today, the outbox) take over.
    res = await fetch(`/v1${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: timeoutSignal(opts.timeoutMs ?? (method === 'GET' ? API_TIMEOUT_MS : API_WRITE_TIMEOUT_MS)),
    });
    json = (await res.json().catch((e: unknown) => {
      // The body stalled past the timeout: as offline as a request that never answered.
      if (e instanceof DOMException && (e.name === 'TimeoutError' || e.name === 'AbortError')) throw e;
      return null;
    })) as typeof json;
  } catch {
    throw new ApiError(0, 'offline', OFFLINE_MESSAGE);
  }
  if (!res.ok) {
    // Only if the token that failed is still the current one (a late reply for
    // a previous session must not end a newer one).
    if (res.status === 401 && path.startsWith('/me') && getToken() === token) {
      endSession();
      onSignedOut?.();
    }
    throw new ApiError(res.status, json?.error?.code ?? 'error', json?.error?.message ?? 'Something went wrong');
  }
  return json as T;
}

const TODAY_KEY = KEYS.today;
/**
 * Today's view, cached on this device so a started workout (its exercises,
 * cues and illustrations) keeps working without signal. Cleared on sign-out.
 */
/**
 * A Today saved by an older version of the app can lack fields added since. Fill them with
 * their defaults so a cached view from before an upgrade renders like a fresh one.
 */
export function upgradeToday(v: TodayView): TodayView {
  const w = v.workout;
  return {
    ...v,
    edited: v.edited ?? false,
    readiness: v.readiness ?? 'normal',
    workout: w && {
      ...w,
      sets: w.sets ?? [],
      droppedItems: w.droppedItems ?? [],
      explanation: w.explanation ?? [],
      musclesTrained: w.musclesTrained ?? [],
      items: (w.items ?? []).map((i) => ({ ...i, targets: i.targets ?? [], mainTargets: i.mainTargets ?? [], earlierExerciseIds: i.earlierExerciseIds ?? [], earlierMainTargets: i.earlierMainTargets ?? {} })),
    },
  };
}

/**
 * Today as shown: `offline` when read from this phone's copy because there is no connection,
 * `stale` when read from it because the server failed, `syncPending` when sets or a finish here
 * haven't reached the server.
 */
export type LocalToday = TodayView & { offline?: boolean; stale?: boolean; syncPending?: boolean };

/** The device's own calendar date, YYYY-MM-DD. */
const localDateNow = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/**
 * This phone's copy of today, for showing at once while the fresh one loads (perf audit F2).
 * Only a copy of today's date: yesterday's workout must never flash up as today's.
 */
export function cachedToday(): LocalToday | null {
  try {
    const cached = localStorage.getItem(TODAY_KEY);
    if (!cached) return null;
    const v = upgradeToday(JSON.parse(cached) as TodayView);
    return v.localDate === localDateNow() ? withLocal(v) : null;
  } catch {
    return null;
  }
}

/** A Today request started early (beside GET /me at launch), handed to the Today screen. */
let prefetched: { at: number; p: Promise<LocalToday> } | null = null;
export function prefetchToday() {
  prefetched = { at: Date.now(), p: getToday() };
  prefetched.p.catch(() => undefined);
}
/** Forget an early Today request: after onboarding or naming it describes a state that is gone (UX audit B6). */
export function dropPrefetch() {
  prefetched = null;
}
/** The prefetched Today if it is fresh (started in the last 20 s), else a new request. */
export function loadToday(): Promise<LocalToday> {
  const p = prefetched && Date.now() - prefetched.at < 20_000 ? prefetched.p : null;
  prefetched = null;
  return p ?? getToday();
}

export async function getToday(): Promise<LocalToday> {
  // A start made offline must reach the server before its fresh view replaces the cached one.
  // Anything saved here while offline (a start, sets, a finish) goes first, so the fresh view includes it.
  if (readStarts().length || readOutbox().length || readFinish().length) await flushOutbox().catch(() => 0);
  try {
    const v = await api<TodayView>('GET', `/me/today?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`);
    localStorage.setItem(TODAY_KEY, JSON.stringify(v));
    return withLocal(v);
  } catch (e) {
    const cached = localStorage.getItem(TODAY_KEY);
    if (e instanceof ApiError && cached) {
      const saved = withLocal(upgradeToday(JSON.parse(cached) as TodayView));
      if (e.status === 0) return { ...saved, offline: true };
      // The server failed (not the request): the saved copy still beats an error screen.
      if (e.status >= 500 || e.status === 429) return { ...saved, stale: true };
    }
    throw e;
  }
}
/** Overlay what this phone has saved but the server hasn't confirmed yet: logged sets and a finish. */
function withLocal(v: TodayView): LocalToday {
  if (!v.workout) return v;
  const ids = new Set(v.workout.sets.map((x) => x.id));
  const unsent = pendingSets(v.workout.id).filter((x) => !ids.has(x.id));
  const workout = { ...v.workout, sets: [...v.workout.sets, ...unsent] };
  const fin = readFinish().find((f) => f.workoutId === workout.id);
  if (fin && v.state !== 'done') return { ...v, state: 'done', syncPending: true, workout: { ...workout, status: fin.body.status, finishedAt: workout.finishedAt ?? new Date().toISOString() } };
  return { ...v, workout, ...(unsent.length || fin ? { syncPending: true } : {}) };
}
export const cacheToday = (v: TodayView) => localStorage.setItem(TODAY_KEY, JSON.stringify(v));
/**
 * A set the server has confirmed leaves the outbox, so the phone's copy of today must keep it:
 * otherwise a later offline read shows fewer sets than were logged.
 */
function rememberSent(workoutId: string, set: SetLog) {
  const cached = localStorage.getItem(TODAY_KEY);
  if (!cached) return;
  const v = JSON.parse(cached) as TodayView;
  if (v.workout?.id !== workoutId || v.workout.sets.some((x) => x.id === set.id)) return;
  cacheToday({ ...v, workout: { ...v.workout, sets: [...v.workout.sets, set] } });
}

// ---- Set outbox: a logged set is saved locally first, then synced. The set id
// is the server's idempotency key, so retries never duplicate.
// Every queued item carries the account it was made under; only that
// account's items are shown or sent.
interface Pending {
  account: string;
  workoutId: string;
  set: SetLog;
}
const readAll = <T,>(key: string): T[] => {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
};
const mine = <T extends { account: string }>(list: T[]) => {
  const a = currentAccount();
  return a ? list.filter((x) => x.account === a) : [];
};
const readOutbox = (): Pending[] => mine(readAll<Pending>(OUTBOX_KEY));
const writeOutbox = (p: Pending[]) => localStorage.setItem(OUTBOX_KEY, JSON.stringify(p));
export const pendingSets = (workoutId: string) => readOutbox().filter((p) => p.workoutId === workoutId).map((p) => p.set);

export function queueSet(workoutId: string, set: SetLog) {
  const account = currentAccount();
  if (!account) return;
  writeOutbox([...readAll<Pending>(OUTBOX_KEY), { account, workoutId, set }]);
  void flushOutbox();
}

const FINISH_KEY = KEYS.finish;
interface PendingFinish { account: string; workoutId: string; body: { status: 'completed' | 'partial'; effort: string | null } }
const readFinish = (): PendingFinish[] => mine(readAll<PendingFinish>(FINISH_KEY));
const dropFinish = (workoutId: string, account: string) =>
  localStorage.setItem(FINISH_KEY, JSON.stringify(readAll<PendingFinish>(FINISH_KEY).filter((x) => !(x.workoutId === workoutId && x.account === account))));
/** Finish a workout; without signal it is queued and sent after its sets. */
export async function finishWorkout(workoutId: string, body: PendingFinish['body']): Promise<'sent' | 'queued'> {
  try {
    await flushOutbox();
    if (readOutbox().some((p) => p.workoutId === workoutId)) throw new ApiError(0, 'offline', 'offline');
    await api('POST', `/me/workouts/${workoutId}/finish`, body);
    return 'sent';
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 0) throw e;
    const account = currentAccount();
    if (!account) throw e;
    dropFinish(workoutId, account);
    localStorage.setItem(FINISH_KEY, JSON.stringify([...readAll<PendingFinish>(FINISH_KEY), { account, workoutId, body }]));
    // Show the finished state on this phone until the server confirms it.
    const cached = localStorage.getItem(TODAY_KEY);
    if (cached) {
      const v = JSON.parse(cached) as TodayView;
      if (v.workout?.id === workoutId) {
        const now = new Date().toISOString();
        cacheToday({ ...v, state: 'done', workout: { ...v.workout, status: body.status, finishedAt: now, effortFeedback: (body.effort as TodayView['workout'] extends infer W ? (W extends { effortFeedback: infer F } ? F : never) : never) ?? v.workout.effortFeedback, sets: [...v.workout.sets, ...pendingSets(workoutId).filter((x) => !v.workout!.sets.some((y) => y.id === x.id))] } });
      }
    }
    return 'queued';
  }
}
// ---- Offline start: the phone starts today's workout itself with its own id.
const START_KEY = KEYS.start;
interface PendingStart { account: string; date: string; workoutId: string; startedAt: string }
const readStarts = (): PendingStart[] => mine(readAll<PendingStart>(START_KEY));
const dropStart = (workoutId: string, account: string) =>
  localStorage.setItem(START_KEY, JSON.stringify(readAll<PendingStart>(START_KEY).filter((x) => !(x.workoutId === workoutId && x.account === account))));
const randomPart = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');

/**
 * Start today's workout. Without signal, the cached plan is started on this phone
 * and the start is queued (sent before its sets). Returns the view to show.
 */
export async function startWorkout(view: TodayView): Promise<TodayView> {
  try {
    await api('POST', `/me/days/${view.localDate}/start`, {});
    return await getToday();
  } catch (e) {
    const account = currentAccount();
    if (!(e instanceof ApiError) || e.status !== 0 || !account || view.state !== 'workout' || !view.workout) throw e;
    const workoutId = `wkt_${randomPart()}`;
    const startedAt = new Date().toISOString();
    localStorage.setItem(START_KEY, JSON.stringify([...readAll<PendingStart>(START_KEY), { account, date: view.localDate, workoutId, startedAt }]));
    const started: TodayView = { ...view, state: 'active', workout: { ...view.workout, id: workoutId, status: 'active', revision: 1, startedAt, sets: [] } };
    cacheToday(started);
    return { ...started, offline: true } as TodayView;
  }
}
/** The server kept a different workout for that day (started elsewhere first): move queued writes to it. */
function repoint(from: string, to: string, account: string) {
  writeOutbox(readAll<Pending>(OUTBOX_KEY).map((p) => (p.workoutId === from && p.account === account ? { ...p, workoutId: to } : p)));
  localStorage.setItem(FINISH_KEY, JSON.stringify(readAll<PendingFinish>(FINISH_KEY).map((f) => (f.workoutId === from && f.account === account ? { ...f, workoutId: to } : f))));
}
/** A start the server refused (the day has passed): its queued sets can never land. */
function dropStarted(workoutId: string, account: string) {
  writeOutbox(readAll<Pending>(OUTBOX_KEY).filter((p) => !(p.workoutId === workoutId && p.account === account)));
  dropFinish(workoutId, account);
  dropStart(workoutId, account);
}

/** Number of logged sets and finishes still waiting to reach the server. */
export const pendingCount = () => readOutbox().length + readFinish().length + readStarts().length;

export function dropQueuedSet(setId: string, account = currentAccount()) {
  writeOutbox(readAll<Pending>(OUTBOX_KEY).filter((p) => !(p.set.id === setId && p.account === account)));
}

/** The set being uploaded right now, if any. */
let sending: string | null = null;
/** Sets removed while their upload was in flight: deleted on the server once it lands. */
const removedWhileSending = new Set<string>();

/**
 * Removes a logged set. A set still waiting in the outbox is just dropped; any other set
 * (already saved, or being sent right now) is deleted on the server too (final audit 1-2).
 */
export async function removeLoggedSet(workoutId: string, setId: string): Promise<void> {
  const queued = readAll<Pending>(OUTBOX_KEY).some((p) => p.set.id === setId && p.account === currentAccount());
  dropQueuedSet(setId);
  if (sending === setId) { removedWhileSending.add(setId); return; }
  if (queued) return;
  try {
    await api('DELETE', `/me/workouts/${workoutId}/sets/${setId}`);
  } catch (e) {
    if (!(e instanceof ApiError && e.status === 404)) throw e;
  }
}

let flushing: Promise<number> | null = null;
/** Send queued sets, then queued finishes. Callers during a send wait for that same send. */
export function flushOutbox(): Promise<number> {
  flushing ??= doFlush().finally(() => { flushing = null; });
  return flushing;
}
async function doFlush(): Promise<number> {
  {
    for (const st of readStarts()) {
      if (st.account !== currentAccount()) break;
      try {
        const res = await api<{ workoutId: string }>('POST', `/me/days/${st.date}/start`, { clientWorkoutId: st.workoutId, startedAt: st.startedAt });
        if (res.workoutId !== st.workoutId) repoint(st.workoutId, res.workoutId, st.account);
        dropStart(st.workoutId, st.account);
      } catch (e) {
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429) dropStarted(st.workoutId, st.account);
        else break;
      }
    }
    const waiting = new Set(readStarts().map((x) => x.workoutId));
    for (const p of readOutbox()) {
      if (waiting.has(p.workoutId)) break;
      // Re-checked before every send: the account may have changed while the
      // previous request was in flight. api() reads the token synchronously,
      // in the same tick as this check.
      if (p.account !== currentAccount()) break;
      // Removed by the person since this loop read the outbox: never upload it.
      if (!readAll<Pending>(OUTBOX_KEY).some((q) => q.set.id === p.set.id && q.account === p.account)) continue;
      sending = p.set.id;
      try {
        await api('POST', `/me/workouts/${p.workoutId}/sets`, p.set);
        sending = null;
        if (removedWhileSending.delete(p.set.id)) {
          await api('DELETE', `/me/workouts/${p.workoutId}/sets/${p.set.id}`).catch(() => undefined);
          continue;
        }
        rememberSent(p.workoutId, p.set);
        dropQueuedSet(p.set.id, p.account);
      } catch (e) {
        sending = null;
        if (removedWhileSending.delete(p.set.id)) continue;
        // An exact replay is accepted by the server, so a 409 means this set id was
        // saved with different values and retrying can never succeed: drop it too.
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429) {
          dropQueuedSet(p.set.id, p.account);
          // Never lose a set quietly: the workout screen tells the person to log it again.
          if (e.status !== 409) window.dispatchEvent(new CustomEvent('rr:set-rejected', { detail: e.message }));
        }
        else break;
      }
    }
    if (readOutbox().length === 0) {
      for (const f of readFinish()) {
        if (f.account !== currentAccount() || waiting.has(f.workoutId)) break;
        try {
          await api('POST', `/me/workouts/${f.workoutId}/finish`, f.body);
        } catch (e) {
          if (!(e instanceof ApiError) || e.status === 0 || e.status >= 500 || e.status === 429) break;
        }
        dropFinish(f.workoutId, f.account);
      }
    }
    window.dispatchEvent(new Event('rr-sync'));
  }
  return readOutbox().length + readFinish().length;
}

window.addEventListener('online', () => void flushOutbox());
setInterval(() => void flushOutbox(), 20_000);
// Send what an earlier visit left queued as soon as the app opens, not 20 s later.
setTimeout(() => void flushOutbox(), 0);

export function newSetId(): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return 'set_' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export const prefs = {
  /** Auto-start the rest countdown after a set. Off by default: rest is user-controlled. */
  get restTimer() {
    return localStorage.getItem('rr.pref.rest') === 'on';
  },
  set restTimer(v: boolean) {
    localStorage.setItem('rr.pref.rest', v ? 'on' : 'off');
  },
  get vibrate() {
    return localStorage.getItem('rr.pref.vibrate') === 'on';
  },
  set vibrate(v: boolean) {
    localStorage.setItem('rr.pref.vibrate', v ? 'on' : 'off');
  },
};
