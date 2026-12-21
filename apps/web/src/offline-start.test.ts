import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SetLog, TodayView } from '@reprhythm/contracts';
import { KEYS, beginSession } from './local.js';

const A = 'acct_a';
const view = {
  preferredName: 'N', units: 'metric', localDate: '2026-12-20', timeZone: 'UTC', state: 'workout',
  workout: { id: 'planned', status: 'planned', revision: 0, startedAt: null, items: [], sets: [] },
  nextTraining: null, reconciliation: null, program: null, checkIn: null, isReviewer: false,
} as unknown as TodayView;
const set = (id: string) => ({ id, itemKey: 'a' }) as unknown as SetLog;

let calls: { path: string; body: unknown }[] = [];
let online = false;
let serverId: string | null = null;

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  calls = [];
  online = false;
  serverId = null;
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    if (!online) throw new TypeError('offline');
    const path = url.replace(/^\/v1/, '');
    const body = init.body ? JSON.parse(init.body as string) : undefined;
    calls.push({ path, body });
    if (path.endsWith('/start')) return new Response(JSON.stringify({ workoutId: serverId ?? (body as { clientWorkoutId: string }).clientWorkoutId }), { status: 200 });
    return new Response('{}', { status: 200 });
  }));
  beginSession('tok-a', A);
});
afterEach(() => vi.unstubAllGlobals());

describe('starting a workout without signal', () => {
  it('starts on the phone, then sends the start before its sets with the same id', async () => {
    const api = await import('./api.js');
    const v = await api.startWorkout(view);
    expect(v.state).toBe('active');
    const id = v.workout!.id;
    expect(id).toMatch(/^wkt_[a-z0-9]{12}$/);
    expect(JSON.parse(localStorage.getItem(KEYS.today)!).state).toBe('active');
    api.queueSet(id, set('s1'));
    expect(api.pendingCount()).toBe(2);

    await api.flushOutbox(); // the offline attempt queueSet began
    online = true;
    await api.flushOutbox();
    expect(calls.map((c) => c.path)).toEqual(['/me/days/2026-12-20/start', `/me/workouts/${id}/sets`]);
    expect((calls[0]!.body as { clientWorkoutId: string }).clientWorkoutId).toBe(id);
    expect(api.pendingCount()).toBe(0);
  });

  it('if another phone started the day first, queued sets move to that workout', async () => {
    const api = await import('./api.js');
    const v = await api.startWorkout(view);
    api.queueSet(v.workout!.id, set('s1'));
    await api.flushOutbox();
    online = true;
    serverId = 'wkt_fromotherphone1';
    await api.flushOutbox();
    expect(calls.map((c) => c.path)).toEqual(['/me/days/2026-12-20/start', '/me/workouts/wkt_fromotherphone1/sets']);
  });

  it('sets wait while the start is still unsent', async () => {
    const api = await import('./api.js');
    const v = await api.startWorkout(view);
    api.queueSet(v.workout!.id, set('s1'));
    await api.flushOutbox();
    expect(calls).toEqual([]);
    expect(api.pendingCount()).toBe(2);
  });
});

describe('recap after losing signal mid-workout', () => {
  it('keeps sets the server already confirmed when today is read offline', async () => {
    const api = await import('./api.js');
    online = true;
    const active = { ...view, state: 'active', workout: { ...view.workout!, id: 'wkt_1', status: 'active', revision: 1, startedAt: '2026-12-20T08:00:00Z' } } as TodayView;
    api.cacheToday(active);
    api.queueSet('wkt_1', set('s1'));
    api.queueSet('wkt_1', set('s2'));
    await api.flushOutbox();
    await api.flushOutbox();
    expect(api.pendingSets('wkt_1')).toEqual([]);
    online = false;
    api.queueSet('wkt_1', set('s3'));
    const v = await api.getToday();
    expect(v.offline).toBe(true);
    expect(v.workout!.sets.map((x) => x.id)).toEqual(['s1', 's2', 's3']);
  });
});
