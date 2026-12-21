import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SetLog } from '@reprhythm/contracts';
import { KEYS, adoptAccountRef, beginSession, endSession, legacyAccountTag, migrateLocal, retagPending, wipePrivate } from './local.js';

const A = 'acct_a';
const B = 'acct_b';
const set = (id: string) => ({ id }) as unknown as SetLog;
const list = (key: string) => JSON.parse(localStorage.getItem(key) ?? '[]') as { account?: string; workoutId: string; set?: { id: string } }[];

/** A phone where account A was signed in and left private data behind. */
function seedA() {
  localStorage.setItem(KEYS.token, 'tok-a');
  localStorage.setItem(KEYS.account, A);
  localStorage.setItem(KEYS.today, JSON.stringify({ workout: { id: 'w_a' } }));
  localStorage.setItem(KEYS.outbox, JSON.stringify([{ account: A, workoutId: 'w_a', set: set('s1') }]));
  localStorage.setItem(KEYS.finish, JSON.stringify([{ account: A, workoutId: 'w_a', body: { status: 'completed', effort: null } }]));
  localStorage.setItem('rr.restEnd', '123');
  localStorage.setItem('rr.setup.v2', '{"d":{},"step":"goal"}');
  localStorage.setItem('rr.pref.rest', 'on');
  sessionStorage.setItem('rr.anything', 'x');
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('wipePrivate', () => {
  it('removes every private key and keeps device preferences', () => {
    seedA();
    wipePrivate();
    expect(Object.keys(localStorage)).toEqual(['rr.pref.rest']);
    expect(sessionStorage.length).toBe(0);
  });
});

describe('endSession (401)', () => {
  it('drops the token, cached workout, rest timer and setup draft', () => {
    seedA();
    endSession();
    for (const k of [KEYS.token, KEYS.account, KEYS.today, 'rr.restEnd', 'rr.setup.v2']) expect(localStorage.getItem(k)).toBeNull();
    expect(localStorage.getItem('rr.pref.rest')).toBe('on');
  });

  it('keeps unsynced writes only with their owner tag', () => {
    seedA();
    localStorage.setItem(KEYS.outbox, JSON.stringify([{ account: A, workoutId: 'w', set: set('s1') }, { workoutId: 'w', set: set('orphan') }]));
    endSession();
    expect(list(KEYS.outbox).map((x) => x.set?.id)).toEqual(['s1']);
    expect(list(KEYS.finish)).toHaveLength(1);
  });
});

describe('beginSession', () => {
  it('wipes another account’s data and drops its queued writes', () => {
    seedA();
    beginSession('tok-b', B);
    expect(localStorage.getItem(KEYS.token)).toBe('tok-b');
    expect(localStorage.getItem(KEYS.account)).toBe(B);
    for (const k of [KEYS.today, KEYS.outbox, KEYS.finish, 'rr.restEnd', 'rr.setup.v2']) expect(localStorage.getItem(k)).toBeNull();
    expect(localStorage.getItem('rr.pref.rest')).toBe('on');
  });

  it('after a 401, the same account gets its unsynced writes back', () => {
    seedA();
    endSession();
    beginSession('tok-a2', A);
    expect(list(KEYS.outbox).map((x) => x.set?.id)).toEqual(['s1']);
    expect(list(KEYS.finish)).toHaveLength(1);
  });

  it('after a 401, a different account never inherits them', () => {
    seedA();
    endSession();
    beginSession('tok-b', B);
    expect(localStorage.getItem(KEYS.outbox)).toBeNull();
    expect(localStorage.getItem(KEYS.finish)).toBeNull();
  });

  it('re-entering the same account keeps its cache', () => {
    seedA();
    beginSession('tok-a2', A);
    expect(localStorage.getItem(KEYS.today)).not.toBeNull();
    expect(localStorage.getItem('rr.setup.v2')).not.toBeNull();
  });
});

describe('migrateLocal', () => {
  it('tags untagged writes of the signed-in session', () => {
    localStorage.setItem(KEYS.token, 'tok-old');
    localStorage.setItem(KEYS.outbox, JSON.stringify([{ workoutId: 'w', set: set('s1') }]));
    migrateLocal();
    const account = localStorage.getItem(KEYS.account);
    expect(account).toMatch(/^acct_legacy_/);
    expect(list(KEYS.outbox)[0]!.account).toBe(account);
  });

  it('drops untagged writes when nobody is signed in', () => {
    localStorage.setItem(KEYS.outbox, JSON.stringify([{ workoutId: 'w', set: set('s1') }]));
    migrateLocal();
    expect(localStorage.getItem(KEYS.outbox)).toBeNull();
    expect(localStorage.getItem(KEYS.account)).toBeNull();
  });
});

describe('account tags', () => {
  it('moves queued writes from the old number-hash tag to the opaque one', async () => {
    const old = await legacyAccountTag('123 456');
    expect(old).toBe(await legacyAccountTag('123456'));
    localStorage.setItem(KEYS.outbox, JSON.stringify([{ account: old, workoutId: 'w1' }, { account: B, workoutId: 'w2' }]));
    retagPending(old, 'acct_ref');
    expect(list(KEYS.outbox).map((x) => x.account)).toEqual(['acct_ref', B]);
  });

  it('adopts the server tag for a signed-in phone and keeps its queued writes', () => {
    localStorage.setItem(KEYS.token, 'tok-a');
    localStorage.setItem(KEYS.account, A);
    localStorage.setItem(KEYS.finish, JSON.stringify([{ account: A, workoutId: 'w1' }]));
    adoptAccountRef('acct_ref');
    expect(localStorage.getItem(KEYS.account)).toBe('acct_ref');
    expect(list(KEYS.finish)[0]!.account).toBe('acct_ref');
  });
});

// ---- api.ts: the 401 handler and the outbox, against a fake server.
describe('api', () => {
  type Call = { path: string; auth: string | null };
  let calls: Call[];
  let reply: (path: string, auth: string | null) => { status: number; body?: unknown };

  beforeEach(() => {
    vi.resetModules();
    calls = [];
    reply = () => ({ status: 200, body: {} });
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      const path = url.replace(/^\/v1/, '');
      const auth = (init.headers as Record<string, string>).authorization ?? null;
      calls.push({ path, auth });
      const r = reply(path, auth);
      return new Response(JSON.stringify(r.body ?? {}), { status: r.status, headers: { 'content-type': 'application/json' } });
    }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('a 401 wipes private data and signs out', async () => {
    seedA();
    const api = await import('./api.js');
    const out = vi.fn();
    api.setSignedOutHandler(out);
    reply = () => ({ status: 401, body: { error: { code: 'unauthorized', message: 'Signed out' } } });
    await expect(api.api('GET', '/me')).rejects.toMatchObject({ status: 401 });
    expect(out).toHaveBeenCalledOnce();
    for (const k of [KEYS.token, KEYS.today, 'rr.restEnd', 'rr.setup.v2']) expect(localStorage.getItem(k)).toBeNull();
  });

  it('a late 401 for an earlier session does not end the current one', async () => {
    const api = await import('./api.js');
    beginSession('tok-a', A);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    vi.stubGlobal('fetch', vi.fn(async () => {
      await gate;
      return new Response('{}', { status: 401 });
    }));
    const pending = api.api('GET', '/me');
    beginSession('tok-b', B);
    localStorage.setItem(KEYS.today, '{}');
    release();
    await expect(pending).rejects.toMatchObject({ status: 401 });
    expect(localStorage.getItem(KEYS.token)).toBe('tok-b');
    expect(localStorage.getItem(KEYS.today)).toBe('{}');
  });

  it('queued sets are only ever sent with their own account’s token', async () => {
    seedA();
    const api = await import('./api.js');
    // A logs a set offline …
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    api.queueSet('w_a', set('s2'));
    await api.flushOutbox();
    expect(list(KEYS.outbox).map((x) => [x.account, x.set?.id])).toEqual([[A, 's1'], [A, 's2']]);
    // … then B signs in on the same phone.
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ path: url, auth: (init.headers as Record<string, string>).authorization ?? null });
      return new Response('{}', { status: 200 });
    }));
    beginSession('tok-b', B);
    await api.flushOutbox();
    expect(calls).toEqual([]);
    expect(api.pendingSets('w_a')).toEqual([]);
    expect(api.pendingCount()).toBe(0);
  });

  it('the same account re-entering sends its own queued sets', async () => {
    seedA();
    const api = await import('./api.js');
    endSession();
    beginSession('tok-a2', A);
    await api.flushOutbox();
    expect(calls.map((c) => [c.path, c.auth])).toEqual([
      ['/me/workouts/w_a/sets', 'Bearer tok-a2'],
      ['/me/workouts/w_a/finish', 'Bearer tok-a2'],
    ]);
    expect(api.pendingCount()).toBe(0);
  });

  it('stops sending if the account changes mid-flush', async () => {
    seedA();
    localStorage.setItem(KEYS.outbox, JSON.stringify([
      { account: A, workoutId: 'w_a', set: set('s1') },
      { account: A, workoutId: 'w_a', set: set('s2') },
    ]));
    const api = await import('./api.js');
    reply = (path) => {
      if (path.endsWith('/sets') && calls.length === 1) beginSession('tok-b', B);
      return { status: 200 };
    };
    await api.flushOutbox();
    expect(calls.map((c) => c.auth)).toEqual(['Bearer tok-a']);
  });
});
