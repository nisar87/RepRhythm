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

export const getToday = () => api<TodayView>('GET', `/me/today?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`);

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

export function dropQueuedSet(setId: string) {
  writeOutbox(readOutbox().filter((p) => p.set.id !== setId));
}

let flushing = false;
export async function flushOutbox(): Promise<number> {
  if (flushing) return readOutbox().length;
  flushing = true;
  try {
    for (const p of readOutbox()) {
      try {
        await api('POST', `/me/workouts/${p.workoutId}/sets`, p.set);
        dropQueuedSet(p.set.id);
      } catch (e) {
        if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 409 && e.status !== 429) dropQueuedSet(p.set.id);
        else break;
      }
    }
  } finally {
    flushing = false;
  }
  return readOutbox().length;
}

window.addEventListener('online', () => void flushOutbox());
setInterval(() => void flushOutbox(), 20_000);

export function newSetId(): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return 'set_' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export const prefs = {
  get restTimer() {
    return localStorage.getItem('rr.pref.rest') !== 'off';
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
