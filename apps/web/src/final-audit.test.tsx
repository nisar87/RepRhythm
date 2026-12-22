/** Final UX/perf audit: stalled requests, failed loads, back-online refresh. */
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { KEYS, beginSession } from './local.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const d = new Date();
const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const restView = { preferredName: 'N', units: 'metric', localDate: today, timeZone: 'UTC', state: 'rest', workout: null, nextTraining: null, reconciliation: null, program: null, checkIn: null, isReviewer: false, edited: false, readiness: 'normal' };

let host: HTMLDivElement;
let root: Root;
let mode: 'offline' | 'ok' | 'error' | 'stall' = 'ok';
let body: unknown = restView;
beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  mode = 'ok';
  body = restView;
  vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => {
    if (mode === 'offline') return Promise.reject(new TypeError('offline'));
    if (mode === 'stall') return new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal!.reason)));
    if (mode === 'error') return Promise.resolve(new Response(JSON.stringify({ error: { code: 'internal', message: 'D1_ERROR: raw server text' } }), { status: 500 }));
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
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
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });

it('a request that stalls is treated as offline', async () => {
  mode = 'stall';
  const { api, ApiError } = await import('./api.js');
  const err = await api('GET', '/me', undefined, { timeoutMs: 10 }).catch((e: unknown) => e);
  expect(err).toBeInstanceOf(ApiError);
  expect((err as InstanceType<typeof ApiError>).status).toBe(0);
});

it('Today shows the saved copy when the server fails, and a retry card when there is none', async () => {
  mode = 'error';
  const { TodayScreen } = await import('./screens/Today.js');
  await act(async () => root.render(<TodayScreen onWorkoutChange={() => {}} />));
  await settle();
  expect(host.textContent).toContain('Couldn’t load today’s workout');
  expect(host.textContent).toContain('Try again');
  expect(host.textContent).not.toContain('D1_ERROR');

  act(() => root.unmount());
  root = createRoot(host);
  localStorage.setItem(KEYS.today, JSON.stringify(restView));
  await act(async () => root.render(<TodayScreen onWorkoutChange={() => {}} />));
  await settle();
  expect(host.textContent).toContain('Rest day');
  expect(host.textContent).toContain('showing your saved copy');
});

it('Today refreshes when the phone comes back online', async () => {
  localStorage.setItem(KEYS.today, JSON.stringify(restView));
  mode = 'offline';
  const { TodayScreen } = await import('./screens/Today.js');
  await act(async () => root.render(<TodayScreen onWorkoutChange={() => {}} />));
  await settle();
  expect(host.textContent).toContain('Offline · showing your saved copy');
  mode = 'ok';
  await act(async () => { window.dispatchEvent(new Event('online')); });
  await settle();
  expect(host.textContent).not.toContain('Offline');
  expect(host.textContent).toContain('Rest day');
});

it('History never says it is empty when the load failed', async () => {
  mode = 'offline';
  const { HistoryScreen } = await import('./screens/History.js');
  await act(async () => root.render(<HistoryScreen />));
  await settle();
  expect(host.textContent).not.toContain('Your history starts here');
  expect(host.textContent).toContain('You’re offline');
  expect(host.textContent).toContain('Try again');
});

it('History shows the saved list offline', async () => {
  localStorage.setItem(KEYS.history, JSON.stringify([{ id: 'w1', localDate: '2026-12-20', status: 'partial', oneTap: false, effort: null, title: 'Upper A', setting: 'gym', setCount: 3, exercises: ['Bench Press'], energy: null }]));
  mode = 'offline';
  const { HistoryScreen } = await import('./screens/History.js');
  await act(async () => root.render(<HistoryScreen />));
  await settle();
  expect(host.textContent).toContain('Upper A');
  expect(host.textContent).toContain('Partly done');
  expect(host.textContent).not.toContain('Your history starts here');
});

it('Nutrition offline with nothing saved explains itself instead of going blank', async () => {
  mode = 'offline';
  const { NutritionScreen } = await import('./screens/Nutrition.js');
  await act(async () => root.render(<NutritionScreen />));
  await settle();
  expect(host.textContent).toContain('targets show here once you’re back online');
  expect(host.textContent).not.toContain('sets you log');
});
