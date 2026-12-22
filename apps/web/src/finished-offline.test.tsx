/** The finished screen after an upgrade: older cached views, offline finishes, and the normal online case. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { KEYS, beginSession } from './local.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A finished Today as an app version before Muscles trained saved it: no musclesTrained, edited, readiness or earlier targets. */
const legacyDone = (state: 'done' | 'active') => ({
  preferredName: 'N', units: 'metric', localDate: '2026-12-21', timeZone: 'UTC', state,
  workout: {
    id: 'wkt_legacy0000001', localDate: '2026-12-21', title: 'Upper A', setting: 'gym', status: state === 'done' ? 'completed' : 'active', revision: 1,
    startedAt: '2026-12-21T10:00:00Z', finishedAt: state === 'done' ? '2026-12-21T10:40:00Z' : null, estimatedMinutes: 40,
    items: [{ key: 'a', exerciseId: 'bench_press', name: 'Bench Press', role: 'anchor', sets: 3, targets: ['chest'], pose: null }],
    sets: [{ id: 'set_1', itemKey: 'a', exerciseId: 'bench_press', setIndex: 0, reps: 8, loadKg: 40, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: '2026-12-21T10:10:00Z' }],
    droppedItems: [], explanation: [], oneTap: false, effortFeedback: 'about_right',
  },
  nextTraining: null, reconciliation: null, program: null, checkIn: null, isReviewer: false,
});

let host: HTMLDivElement;
let root: Root;
let online = false;
let serverView: unknown = null;
beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  online = false;
  vi.stubGlobal('fetch', vi.fn(async () => {
    if (!online) throw new TypeError('offline');
    return new Response(JSON.stringify(serverView), { status: 200 });
  }));
  beginSession('tok-a', 'acct_a');
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function show() {
  const { TodayScreen } = await import('./screens/Today.js');
  await act(async () => root.render(<TodayScreen onWorkoutChange={() => {}} />));
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  return host.textContent ?? '';
}

it('an older cached finished workout opens offline without crashing', async () => {
  localStorage.setItem(KEYS.today, JSON.stringify(legacyDone('done')));
  const text = await show();
  expect(text).toContain('Workout done');
  expect(text).toContain('What you logged');
});

it('a finish queued offline says the muscle summary comes after sync', async () => {
  localStorage.setItem(KEYS.today, JSON.stringify(legacyDone('active')));
  const api = await import('./api.js');
  expect(await api.finishWorkout('wkt_legacy0000001', { status: 'completed', effort: null })).toBe('queued');
  const text = await show();
  expect(text).toContain('Workout done');
  expect(text).toContain('Muscle summary available after sync.');
});

it('online, the server counts show on the body map list', async () => {
  online = true;
  const v = legacyDone('done');
  serverView = { ...v, edited: false, readiness: 'normal', workout: { ...v.workout, musclesTrained: [{ target: 'chest', sets: 1 }] } };
  const text = await show();
  expect(text).toContain('Muscles trained');
  expect(text).toContain('Chest1 set');
  expect(text).not.toContain('after sync');
});

it('a partial workout is called Partly done on the recap, as in History', async () => {
  localStorage.setItem(KEYS.today, JSON.stringify(legacyDone('active')));
  const v = legacyDone('active');
  localStorage.setItem(KEYS.today, JSON.stringify({ ...v, workout: { ...v.workout, items: [...v.workout.items, { ...v.workout.items[0], key: 'b', exerciseId: 'row', name: 'Row' }] } }));
  const api = await import('./api.js');
  expect(await api.finishWorkout('wkt_legacy0000001', { status: 'partial', effort: null })).toBe('queued');
  const text = await show();
  expect(text).toContain('Partly done');
  expect(text).toContain('1 of 2 exercises');
  expect(text).not.toContain('Workout done');
  expect(text).toContain('40 kg × 8');
});
