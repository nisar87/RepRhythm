/// <reference types="node" />
/**
 * Drives the real /v1 Hono app against the in-memory D1 stand-in.
 * Accounts and sessions are inserted directly (sign-in has its own checks);
 * the starter catalog is loaded and marked approved so plans can be built.
 */
import { readFileSync } from 'node:fs';
import type { Exercise } from '@reprhythm/contracts';
import { createApp } from '../../src/app.js';
import { _resetCatalogCacheForTests } from '../../src/catalog.js';
import type { Env } from '../../src/env.js';
import { newId, nowIso, randomToken, sha256Hex } from '../../src/util.js';
import { asD1, migratedD1, type TestD1 } from './d1.js';

const CATALOG = new URL('../../../../content/catalog/starter/', import.meta.url);

export function starterExercises(): Exercise[] {
  return ['gym.json', 'home-bands.json'].flatMap((f) => {
    const raw = JSON.parse(readFileSync(new URL(f, CATALOG), 'utf8')) as Exercise[] | { exercises: Exercise[] };
    return Array.isArray(raw) ? raw : raw.exercises;
  });
}

export interface Harness {
  db: TestD1;
  env: Env;
  waits: Promise<unknown>[];
  call: (method: string, path: string, opts?: { body?: unknown; token?: string; headers?: Record<string, string> }) => Promise<{ status: number; json: any }>;
  /** The raw response, for form posts, redirects and HTML. */
  fetch: (path: string, init?: RequestInit) => Promise<Response>;
}

export function harness(overrides: Partial<Env> = {}): Harness {
  _resetCatalogCacheForTests();
  const db = migratedD1();
  const env = { DB: asD1(db), ENVIRONMENT: 'test', ACCOUNT_PEPPER: 'p'.repeat(40), PROGRAM_RUNNER: undefined as unknown as DurableObjectNamespace, ...overrides } as Env;
  const app = createApp();
  const waits: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => void waits.push(p), passThroughOnException: () => undefined, props: {} } as unknown as ExecutionContext;
  const call: Harness['call'] = async (method, path, opts = {}) => {
    const headers: Record<string, string> = { ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}), ...opts.headers };
    const res = await app.request(path, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) }, env, ctx);
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  const fetch: Harness['fetch'] = (path, init = {}) => Promise.resolve(app.request(path, init, env, ctx));
  return { db, env, waits, call, fetch };
}

export function seedCatalog(h: Harness): void {
  const now = nowIso();
  const stmt = h.db.sqlite.prepare('INSERT INTO catalog_exercises (id, version, status, source, data, flagged, priority, updated_at) VALUES (?, ?, ?, ?, ?, 0, 100, ?)');
  for (const e of starterExercises()) {
    const approved = { ...e, demandTagsReviewed: true, review: { ...e.review, status: 'approved' as const } };
    stmt.run(e.id, e.version, 'approved', e.provenance.source, JSON.stringify(approved), now);
  }
  h.db.sqlite.exec("UPDATE catalog_meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'revision'");
  _resetCatalogCacheForTests();
}

export async function addAccount(h: Harness, opts: { name?: string | null; role?: 'user' | 'reviewer' | 'admin' } = {}): Promise<{ id: string; token: string }> {
  const id = newId('acc_');
  const now = nowIso();
  h.db.sqlite.prepare('INSERT INTO accounts (id, number_hash, number_hint, preferred_name, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, newId('h_'), '', opts.name === undefined ? 'Tester' : opts.name, opts.role ?? 'user', now, now);
  const token = randomToken();
  h.db.sqlite.prepare('INSERT INTO device_sessions (token_hash, account_id, created_at, last_seen_at) VALUES (?, ?, ?, ?)').run(await sha256Hex(token), id, now, now);
  return { id, token };
}

export const PROFILE = {
  expectedRevision: 0,
  profile: {
    ageYears: 30, goals: ['muscle_gain', 'strength'], primaryGoal: 'muscle_gain', focusAreas: [], startingPoint: 'muscular',
    experience: 'experienced', yearsTrained: 7, weekdays: [0, 1, 2, 3, 4, 5, 6], sessionMinutes: 60, defaultSetting: 'gym',
    timeZone: 'UTC', units: 'metric', baselineActivity: 'on_feet_some', heightCm: null, weightKg: null, equationSex: null,
  },
  equipment: [
    { setting: 'gym', items: ['barbell', 'squat_rack', 'leg_press', 'hack_squat', 'dumbbell', 'flat_bench', 'chest_press_machine', 'lat_pulldown', 'hip_thrust_machine', 'back_extension_bench'], bandLevels: { mini: [], long: [] } },
    { setting: 'home', items: ['bodyweight', 'floor_mat', 'mini_loop_band'], bandLevels: { mini: ['light', 'medium', 'heavy'], long: [] } },
  ],
  restrictions: [],
};

/** An onboarded account with a catalog: Today is a workout every day. */
export async function onboarded(h: Harness): Promise<{ id: string; token: string }> {
  seedCatalog(h);
  const acc = await addAccount(h);
  const put = await h.call('PUT', '/v1/me/profile', { body: PROFILE, token: acc.token });
  if (put.status !== 200) throw new Error(`onboarding failed: ${put.status} ${JSON.stringify(put.json)}`);
  return acc;
}
