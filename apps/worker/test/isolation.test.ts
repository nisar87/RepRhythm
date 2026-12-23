/**
 * Privacy between people: one person can never see or change another's name, plan, exercises,
 * workouts, body logs, limits, notes, food targets, feedback or AI connections, through any
 * app route or AI-assistant tool, even with the other person's ids in hand.
 */
import { describe, expect, it } from 'vitest';
import { addAccount, harness, PROFILE, seedCatalog, type Harness } from './helpers/harness.js';
import { numberHash } from '../src/auth.js';
import { pkceS256 } from '../src/mcp/oauth.js';

const SECRET_NAME = 'Karinsecretname';
const SECRET_NOTE = 'karin-private-knee-note';
const VERIFIER = 'x'.repeat(48);

async function person(h: Harness, name: string, number: string, weightKg: number, note: string | null) {
  const acc = await addAccount(h, { name });
  h.db.sqlite.prepare('UPDATE accounts SET number_hash = ? WHERE id = ?').run(await numberHash(h.env, number), acc.id);
  const body = { ...PROFILE, profile: { ...PROFILE.profile, weightKg, heightCm: 170, equationSex: 'female' }, restrictions: note ? [{ code: 'other', duration: 'ongoing', note, clinicianProvided: false }] : [] };
  expect((await h.call('PUT', '/v1/me/profile', { token: acc.token, body })).status).toBe(200);
  return acc;
}

async function mcpToken(h: Harness, token: string, number: string) {
  await h.call('PUT', '/v1/me/ai', { token, body: { enabled: true } });
  const reg = (await (await h.fetch('/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude', redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] }) })).json()) as any;
  const form = new URLSearchParams({ client_id: reg.client_id, redirect_uri: 'https://claude.ai/api/mcp/auth_callback', state: 's', code_challenge: await pkceS256(VERIFIER), code_challenge_method: 'S256', response_type: 'code', number, decision: 'allow' });
  const res = await h.fetch('/oauth/authorize', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form.toString() });
  const code = new URL(res.headers.get('location')!).searchParams.get('code')!;
  const t = (await (await h.fetch('/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: reg.client_id, code_verifier: VERIFIER }).toString() })).json()) as any;
  return t.access_token as string;
}

async function tool(h: Harness, access: string, name: string, args: Record<string, unknown> = {}) {
  const r = await h.fetch('/mcp', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${access}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) });
  const j = (await r.json()) as any;
  return { isError: !!j.result.isError, text: j.result.content[0].text as string };
}

describe('privacy between people', () => {
  it('Wasif cannot see or change anything of Karin’s, in the app or through an AI assistant', async () => {
    const h = harness();
    seedCatalog(h);
    const karin = await person(h, SECRET_NAME, '271828', 63.7, SECRET_NOTE);
    const wasif = await person(h, 'Wasif', '314159', 81.2, null);

    // Karin uses the app: a started workout with a logged set, a pain report, a hidden exercise, body log, feedback.
    const today = (await h.call('GET', '/v1/me/today', { token: karin.token })).json;
    const start = await h.call('POST', `/v1/me/days/${today.localDate}/start`, { token: karin.token, body: {} });
    expect(start.status).toBe(200);
    const kw = (await h.call('GET', '/v1/me/today', { token: karin.token })).json.workout;
    const item = kw.items.find((i: any) => i.role !== 'warmup');
    const setId = 'set_karin_000001';
    expect((await h.call('POST', `/v1/me/workouts/${kw.id}/sets`, { token: karin.token, body: { id: setId, itemKey: item.key, exerciseId: item.exerciseId, setIndex: 0, reps: 9, loadKg: 37.5, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: new Date().toISOString() } })).status).toBe(200);
    await h.call('PUT', `/v1/me/body-logs/${today.localDate}`, { token: karin.token, body: { weightKg: 63.7, waistCm: 71.3 } });
    await h.call('POST', '/v1/me/feedback', { token: karin.token, body: { kind: 'other', message: 'karin-private-feedback', screen: 'today', contactOk: true } });
    const kProfile = (await h.call('GET', '/v1/me/profile', { token: karin.token })).json;
    const kLimit = kProfile.restrictions[0].id as string;
    const kAccess = await mcpToken(h, karin.token, '271828');
    const kChange = JSON.parse((await tool(h, kAccess, 'update_schedule', { sessionMinutes: 45 })).text).changeId as string;
    const kGrant = (await h.call('GET', '/v1/me/ai', { token: karin.token })).json.connections[0].id as string;

    const leaks = (x: unknown) => {
      const s = JSON.stringify(x);
      // Her numbers count only next to their labels (drawings are full of numbers).
      const numbers = [/"weightKg":63\.7\b/, /"waistCm":71\.3\b/, /"(loadKg|load_kg|kg)":37\.5\b/, /"reps":9,"(loadKg|load_kg|kg)"/].filter((re) => re.test(s)).map(String);
      return [...[SECRET_NAME, SECRET_NOTE, 'karin-private-feedback', kw.id, setId, kLimit, kChange, kGrant, karin.id].filter((v) => s.includes(v)), ...numbers];
    };

    // 0. The detector works: Karin's own screens do show her data.
    expect(leaks((await h.call('GET', '/v1/me/profile', { token: karin.token })).json)).toEqual(expect.arrayContaining([SECRET_NOTE]));
    expect(leaks((await h.call('GET', '/v1/me/body-logs', { token: karin.token })).json).length).toBeGreaterThan(0);
    expect(leaks((await h.call('GET', '/v1/me/today', { token: karin.token })).json)).toEqual(expect.arrayContaining([kw.id, setId]));
    expect(leaks((await tool(h, kAccess, 'get_overview')).text)).toEqual(expect.arrayContaining([SECRET_NOTE]));

    // 1. Every screen Wasif can open shows only Wasif.
    const reads = ['/v1/me', '/v1/me/profile', '/v1/me/today', '/v1/me/history', '/v1/me/week', '/v1/me/consistency', '/v1/me/strength', '/v1/me/corrections', '/v1/me/nutrition', '/v1/me/body-logs', '/v1/me/plan/why', '/v1/me/plan/sheet', '/v1/me/program', '/v1/me/programs/status', '/v1/me/reminders', '/v1/me/devices', '/v1/me/ai', '/v1/me/export', `/v1/me/progress/${item.exerciseId}`];
    for (const path of reads) {
      const r = await h.call('GET', path, { token: wasif.token });
      expect(r.status, path).toBeLessThan(500);
      expect(leaks(r.json), path).toEqual([]);
    }

    // 2. Owner-only lists (people, Claude usage, feedback inbox) are closed to him.
    for (const path of ['/v1/admin/accounts', '/v1/admin/accounts/usage', '/v1/admin/feedback']) {
      const r = await h.call('GET', path, { token: wasif.token });
      expect(r.status, path).toBe(403);
      expect(leaks(r.json), path).toEqual([]);
    }

    // 3. With Karin's ids he can't log, delete, finish, rate, resolve, undo or disconnect anything of hers.
    const tries: [string, string, unknown?][] = [
      ['POST', `/v1/me/workouts/${kw.id}/sets`, { id: 'set_wasif_000001', itemKey: item.key, exerciseId: item.exerciseId, setIndex: 1, reps: 1, loadKg: 1, bandLevel: null, durationSeconds: null, rir: 0, loggedAt: new Date().toISOString() }],
      ['DELETE', `/v1/me/workouts/${kw.id}/sets/${setId}`],
      ['POST', `/v1/me/workouts/${kw.id}/finish`, { status: 'completed', effort: null }],
      ['POST', `/v1/me/workouts/${kw.id}/effort`, { effort: 'too_easy' }],
      ['POST', `/v1/me/restrictions/${kLimit}/resolve`, {}],
      ['POST', `/v1/me/ai/changes/${kChange}/undo`, {}],
      ['DELETE', `/v1/me/ai/connections/${kGrant}`],
      // Re-using her set id must not overwrite or reveal her set.
      ['POST', `/v1/me/workouts/${kw.id}/sets`, { id: setId, itemKey: item.key, exerciseId: item.exerciseId, setIndex: 0, reps: 1, loadKg: 1, bandLevel: null, durationSeconds: null, rir: 0, loggedAt: new Date().toISOString() }],
    ];
    for (const [method, path, body] of tries) {
      const r = await h.call(method, path, { token: wasif.token, body });
      expect(r.status, `${method} ${path}`).toBeGreaterThanOrEqual(400);
      expect(leaks(r.json), `${method} ${path}`).toEqual([]);
    }
    // Starting his own day with her workout id gets him a new id, never hers.
    const ws = await h.call('POST', `/v1/me/days/${today.localDate}/start`, { token: wasif.token, body: { clientWorkoutId: kw.id } });
    expect(ws.json.workoutId).not.toBe(kw.id);

    // 4. His AI assistant sees only him, and can't act on her ids.
    const wAccess = await mcpToken(h, wasif.token, '314159');
    for (const name of ['get_overview', 'get_plan', 'get_today', 'get_history', 'get_progress', 'get_nutrition', 'list_changes']) {
      const r = await tool(h, wAccess, name);
      expect(leaks(r.text), name).toEqual([]);
    }
    expect(leaks((await tool(h, wAccess, 'get_workout_sets', { date: today.localDate })).text)).toEqual([]);
    for (const [name, args] of [['undo_change', { changeId: kChange }], ['clear_limit', { limitId: kLimit }]] as const) {
      const r = await tool(h, wAccess, name, args);
      expect(r.isError, name).toBe(true);
      expect(leaks(r.text), name).toEqual([]);
    }
    // His access token can't be used as an app session.
    expect((await h.call('GET', '/v1/me/profile', { token: wAccess })).status).toBe(401);

    // 5. Karin's data is untouched.
    const after = (await h.call('GET', '/v1/me/today', { token: karin.token })).json.workout;
    expect(after.id).toBe(kw.id);
    expect(after.status).toBe('active');
    expect(after.sets.map((s: any) => [s.id, s.reps, s.loadKg])).toEqual([[setId, 9, 37.5]]);
    const kp = (await h.call('GET', '/v1/me/profile', { token: karin.token })).json;
    expect(kp.restrictions.find((r: any) => r.id === kLimit).status).toBe('active');
    const kai = (await h.call('GET', '/v1/me/ai', { token: karin.token })).json;
    expect(kai.connections.map((c: any) => c.id)).toEqual([kGrant]);
    expect(kai.changes.find((c: any) => c.id === kChange).undone).toBe(false);
  });
});
