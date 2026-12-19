import type { SetLog, TodayView } from '@reprhythm/contracts';

const TOKEN_KEY = 'rr.token';
const OUTBOX_KEY = 'rr.outbox';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string) => localStorage.setItem(TOKEN_KEY, t);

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
    if (res.status === 401 && path.startsWith('/me')) {
      localStorage.removeItem(TOKEN_KEY);
      onSignedOut?.();
    }
    throw new ApiError(res.status, json?.error?.code ?? 'error', json?.error?.message ?? 'Something went wrong');
  }
  return json as T;
}

const TODAY_KEY = 'rr.today';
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
interface Pending {
  workoutId: string;
  set: SetLog;
}
const readOutbox = (): Pending[] => JSON.parse(localStorage.getItem(OUTBOX_KEY) ?? '[]') as Pending[];
const writeOutbox = (p: Pending[]) => localStorage.setItem(OUTBOX_KEY, JSON.stringify(p));
export const pendingSets = (workoutId: string) => readOutbox().filter((p) => p.workoutId === workoutId).map((p) => p.set);

export function queueSet(workoutId: string, set: SetLog) {
  writeOutbox([...readOutbox(), { workoutId, set }]);
  void flushOutbox();
}

const FINISH_KEY = 'rr.finishbox';
interface PendingFinish { workoutId: string; body: { status: 'completed' | 'partial'; effort: string | null } }
const readFinish = (): PendingFinish[] => JSON.parse(localStorage.getItem(FINISH_KEY) ?? '[]') as PendingFinish[];
/** Finish a workout; without signal it is queued and sent after its sets. */
export async function finishWorkout(workoutId: string, body: PendingFinish['body']): Promise<'sent' | 'queued'> {
  try {
    await flushOutbox();
    if (readOutbox().some((p) => p.workoutId === workoutId)) throw new ApiError(0, 'offline', 'offline');
    await api('POST', `/me/workouts/${workoutId}/finish`, body);
    return 'sent';
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 0) throw e;
    localStorage.setItem(FINISH_KEY, JSON.stringify([...readFinish().filter((f) => f.workoutId !== workoutId), { workoutId, body }]));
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

export function dropQueuedSet(setId: string) {
  writeOutbox(readOutbox().filter((p) => p.set.id !== setId));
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
      try {
        await api('POST', `/me/workouts/${p.workoutId}/sets`, p.set);
        dropQueuedSet(p.set.id);
      } catch (e) {
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 409 && e.status !== 429) dropQueuedSet(p.set.id);
        else break;
      }
    }
    if (readOutbox().length === 0) {
      for (const f of readFinish()) {
        try {
          await api('POST', `/me/workouts/${f.workoutId}/finish`, f.body);
        } catch (e) {
          if (!(e instanceof ApiError) || e.status === 0 || e.status >= 500 || e.status === 429) break;
        }
        localStorage.setItem(FINISH_KEY, JSON.stringify(readFinish().filter((x) => x.workoutId !== f.workoutId)));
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
