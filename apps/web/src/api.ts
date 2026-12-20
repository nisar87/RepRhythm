import type { SetLog, TodayView } from '@reprhythm/contracts';
import { KEYS, beginSession, currentAccount, endSession, migrateLocal } from './local.js';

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

/** Removes everything this app stored on the device. */
export function clearDevice() {
  localStorage.clear();
  sessionStorage.clear();
}

let onSignedOut: (() => void) | null = null;
export const setSignedOutHandler = (fn: () => void) => (onSignedOut = fn);

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`/v1${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'offline', 'You seem to be offline. Your sets are saved and will sync.');
  }
  const json = (await res.json().catch(() => null)) as { error?: { code: string; message: string } } | null;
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
export async function getToday(): Promise<TodayView & { offline?: boolean }> {
  try {
    const v = await api<TodayView>('GET', `/me/today?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`);
    localStorage.setItem(TODAY_KEY, JSON.stringify(v));
    return withLocal(v);
  } catch (e) {
    const cached = localStorage.getItem(TODAY_KEY);
    if (e instanceof ApiError && e.status === 0 && cached) return { ...withLocal(JSON.parse(cached) as TodayView), offline: true };
    throw e;
  }
}
/** Overlay what this phone has saved but the server hasn't confirmed yet: logged sets and a finish. */
function withLocal(v: TodayView): TodayView {
  if (!v.workout) return v;
  const ids = new Set(v.workout.sets.map((x) => x.id));
  const workout = { ...v.workout, sets: [...v.workout.sets, ...pendingSets(v.workout.id).filter((x) => !ids.has(x.id))] };
  const fin = readFinish().find((f) => f.workoutId === workout.id);
  if (fin && v.state !== 'done') return { ...v, state: 'done', workout: { ...workout, status: fin.body.status, finishedAt: workout.finishedAt ?? new Date().toISOString() } };
  return { ...v, workout };
}
export const cacheToday = (v: TodayView) => localStorage.setItem(TODAY_KEY, JSON.stringify(v));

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
        cacheToday({ ...v, state: 'done', workout: { ...v.workout, status: body.status, finishedAt: now, sets: [...v.workout.sets, ...pendingSets(workoutId).filter((x) => !v.workout!.sets.some((y) => y.id === x.id))] } });
      }
    }
    return 'queued';
  }
}
/** Number of logged sets and finishes still waiting to reach the server. */
export const pendingCount = () => readOutbox().length + readFinish().length;

export function dropQueuedSet(setId: string, account = currentAccount()) {
  writeOutbox(readAll<Pending>(OUTBOX_KEY).filter((p) => !(p.set.id === setId && p.account === account)));
}

let flushing: Promise<number> | null = null;
/** Send queued sets, then queued finishes. Callers during a send wait for that same send. */
export function flushOutbox(): Promise<number> {
  flushing ??= doFlush().finally(() => { flushing = null; });
  return flushing;
}
async function doFlush(): Promise<number> {
  {
    for (const p of readOutbox()) {
      // Re-checked before every send: the account may have changed while the
      // previous request was in flight. api() reads the token synchronously,
      // in the same tick as this check.
      if (p.account !== currentAccount()) break;
      try {
        await api('POST', `/me/workouts/${p.workoutId}/sets`, p.set);
        dropQueuedSet(p.set.id, p.account);
      } catch (e) {
        // An exact replay is accepted by the server, so a 409 means this set id was
        // saved with different values and retrying can never succeed: drop it too.
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429) dropQueuedSet(p.set.id, p.account);
        else break;
      }
    }
    if (readOutbox().length === 0) {
      for (const f of readFinish()) {
        if (f.account !== currentAccount()) break;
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
