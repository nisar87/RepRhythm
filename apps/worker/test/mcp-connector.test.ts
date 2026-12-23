/** AI assistant connector (D-45): OAuth sign-in, MCP tools, checked changes and undo. */
import { addDays, isoWeekday } from '@reprhythm/planning';
import { describe, expect, it } from 'vitest';
import { harness, onboarded, type Harness } from './helpers/harness.js';
import { numberHash } from '../src/auth.js';
import { pkceS256 } from '../src/mcp/oauth.js';

const NUMBER = '482915';
const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';
const VERIFIER = 'v'.repeat(20) + 'erifier-for-tests-0123456789abcdefghij';

async function setup(opts: { enable?: boolean } = {}) {
  const h = harness();
  const acc = await onboarded(h);
  h.db.sqlite.prepare('UPDATE accounts SET number_hash = ? WHERE id = ?').run(await numberHash(h.env, NUMBER), acc.id);
  if (opts.enable !== false) expect((await h.call('PUT', '/v1/me/ai', { token: acc.token, body: { enabled: true } })).status).toBe(200);
  return { h, acc };
}

async function register(h: Harness, redirect = REDIRECT) {
  const r = await h.fetch('/oauth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude', redirect_uris: [redirect] }) });
  return { status: r.status, json: (await r.json()) as any };
}

async function authorize(h: Harness, clientId: string, number = NUMBER, decision = 'allow') {
  const form = new URLSearchParams({ client_id: clientId, redirect_uri: REDIRECT, state: 'st8', code_challenge: await pkceS256(VERIFIER), code_challenge_method: 'S256', response_type: 'code', number, decision });
  return h.fetch('/oauth/authorize', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form.toString() });
}

async function token(h: Harness, body: Record<string, string>) {
  const r = await h.fetch('/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body).toString() });
  return { status: r.status, json: (await r.json()) as any };
}

async function connect(h: Harness) {
  const client = (await register(h)).json.client_id as string;
  const res = await authorize(h, client);
  // 303 after the form, and no form-action rule: it would block the AI app's own onward redirect.
  expect(res.status).toBe(303);
  const code = new URL(res.headers.get('location')!).searchParams.get('code')!;
  const t = await token(h, { grant_type: 'authorization_code', code, client_id: client, redirect_uri: REDIRECT, code_verifier: VERIFIER });
  expect(t.status).toBe(200);
  return { client, access: t.json.access_token as string, refresh: t.json.refresh_token as string };
}

function rpc(h: Harness, access: string, method: string, params?: unknown, id: number | undefined = 1) {
  return h.fetch('/mcp', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${access}` }, body: JSON.stringify({ jsonrpc: '2.0', ...(id === undefined ? {} : { id }), method, params }) });
}

async function tool(h: Harness, access: string, name: string, args: Record<string, unknown> = {}) {
  const r = await rpc(h, access, 'tools/call', { name, arguments: args });
  const j = (await r.json()) as any;
  const text = j.result.content[0].text as string;
  return { isError: !!j.result.isError, text, data: j.result.isError ? null : JSON.parse(text) };
}

describe('AI connector: sign-in', () => {
  it('publishes OAuth discovery for the MCP endpoint', async () => {
    const { h } = await setup();
    const pr = (await (await h.fetch('/.well-known/oauth-protected-resource')).json()) as any;
    expect(pr.resource).toMatch(/\/mcp$/);
    const as = (await (await h.fetch('/.well-known/oauth-authorization-server')).json()) as any;
    expect(as.code_challenge_methods_supported).toEqual(['S256']);
    expect(as.registration_endpoint).toMatch(/\/oauth\/register$/);
  });

  it('registers only Claude, ChatGPT and loopback redirect addresses', async () => {
    const { h } = await setup();
    expect((await register(h, 'https://evil.example/cb')).status).toBe(400);
    expect((await register(h, 'https://claude.ai.evil.example/cb')).status).toBe(400);
    expect((await register(h, 'https://chatgpt.com/connector_platform_oauth_redirect')).status).toBe(201);
    expect((await register(h, 'http://localhost:6274/callback')).status).toBe(201);
    expect((await register(h)).json.client_id).toMatch(/^cl_/);
  });

  it('shows a consent page, needs the person’s number, and needs the connector turned on', async () => {
    const { h, acc } = await setup({ enable: false });
    const client = (await register(h)).json.client_id;
    const page = await h.fetch(`/oauth/authorize?${new URLSearchParams({ client_id: client, redirect_uri: REDIRECT, response_type: 'code', code_challenge: await pkceS256(VERIFIER), code_challenge_method: 'S256', state: 's' })}`);
    expect(page.status).toBe(200);
    expect(page.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(page.headers.get('content-security-policy')).not.toContain('form-action');
    expect(await page.text()).toContain('Connect Claude?');
    expect(await (await authorize(h, client)).text()).toContain('First turn on');
    await h.call('PUT', '/v1/me/ai', { token: acc.token, body: { enabled: true } });
    expect(await (await authorize(h, client, '111111')).text()).toContain('couldn’t find that number');
    const denied = await authorize(h, client, NUMBER, 'deny');
    expect(new URL(denied.headers.get('location')!).searchParams.get('error')).toBe('access_denied');
    const ok = await authorize(h, client);
    const back = new URL(ok.headers.get('location')!);
    expect(back.origin + back.pathname).toBe(REDIRECT);
    expect(back.searchParams.get('state')).toBe('st8');
    expect(back.searchParams.get('code')).toBeTruthy();
  });

  it('never redirects to an address the app did not register', async () => {
    const { h } = await setup();
    const client = (await register(h)).json.client_id;
    const r = await h.fetch(`/oauth/authorize?${new URLSearchParams({ client_id: client, redirect_uri: 'https://claude.ai/other', response_type: 'code', code_challenge: await pkceS256(VERIFIER), code_challenge_method: 'S256' })}`);
    expect(r.status).toBe(400);
    expect(r.headers.get('location')).toBeNull();
  });

  it('checks PKCE, uses a code once, and rotates refresh tokens', async () => {
    const { h } = await setup();
    const client = (await register(h)).json.client_id;
    const code = new URL((await authorize(h, client)).headers.get('location')!).searchParams.get('code')!;
    expect((await token(h, { grant_type: 'authorization_code', code, client_id: client, code_verifier: 'wrong'.repeat(10) })).status).toBe(400);
    // The failed try spent the code: a stolen code can't be retried.
    expect((await token(h, { grant_type: 'authorization_code', code, client_id: client, code_verifier: VERIFIER })).status).toBe(400);
    const c = await connect(h);
    const r1 = await token(h, { grant_type: 'refresh_token', refresh_token: c.refresh, client_id: c.client });
    expect(r1.status).toBe(200);
    expect((await token(h, { grant_type: 'refresh_token', refresh_token: c.refresh, client_id: c.client })).status).toBe(400);
    expect((await (await rpc(h, r1.json.access_token, 'ping')).json() as any).result).toEqual({});
  });
});

describe('AI connector: MCP', () => {
  it('asks for sign-in without a token, then answers initialize and lists tools', async () => {
    const { h } = await setup();
    const r = await h.fetch('/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"jsonrpc":"2.0","id":1,"method":"initialize"}' });
    expect(r.status).toBe(401);
    expect(r.headers.get('www-authenticate')).toContain('resource_metadata=');
    const { access } = await connect(h);
    const init = (await (await rpc(h, access, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } })).json()) as any;
    expect(init.result.protocolVersion).toBe('2025-06-18');
    expect(init.result.capabilities.tools).toBeTruthy();
    expect((await rpc(h, access, 'notifications/initialized', undefined, undefined)).status).toBe(202);
    const list = (await (await rpc(h, access, 'tools/list')).json()) as any;
    const names = list.result.tools.map((t: any) => t.name);
    for (const n of ['get_overview', 'get_plan', 'get_history', 'get_progress', 'get_nutrition', 'find_exercises', 'choose_exercise', 'update_schedule', 'update_goals', 'report_pain', 'undo_change']) expect(names).toContain(n);
    expect(list.result.tools.find((t: any) => t.name === 'get_plan').annotations.readOnlyHint).toBe(true);
    expect(list.result.tools.find((t: any) => t.name === 'choose_exercise').inputSchema.type).toBe('object');
  });

  it('reads the overview, plan, nutrition, progress and history', async () => {
    const { h } = await setup();
    const { access } = await connect(h);
    const o = await tool(h, access, 'get_overview');
    expect(o.data.trainingDays).toHaveLength(7);
    expect(o.data.equipment.gym).toContain('barbell');
    const p = await tool(h, access, 'get_plan');
    expect(p.data.sessions.length).toBeGreaterThan(0);
    expect(p.data.sessions[0].exercises[0]).toMatchObject({ key: expect.any(String), exerciseId: expect.any(String), sets: expect.any(Number) });
    expect((await tool(h, access, 'get_plan', { place: 'home' })).data.sessions[0].place).toBe('home');
    expect((await tool(h, access, 'get_nutrition')).isError).toBe(false);
    expect((await tool(h, access, 'get_progress')).data.lastSixWeeks).toBeDefined();
    expect((await tool(h, access, 'get_history')).data.workouts).toEqual([]);
    expect((await tool(h, access, 'get_today')).data.date).toMatch(/^\d{4}-/);
  });

  it('accepts an allowed exercise for a planned movement, keeps it in the plan, and undoes it', async () => {
    const { h, acc } = await setup();
    const { access } = await connect(h);
    const plan = (await tool(h, access, 'get_plan')).data;
    const session = plan.sessions[0];
    const ex = session.exercises.find((e: any) => e.role !== 'conditioning');
    const options = (await tool(h, access, 'find_exercises', { slotCode: session.slotCode, key: ex.key })).data.exercises as any[];
    const other = options.find((o) => o.exerciseId !== ex.exerciseId && !session.exercises.some((e: any) => e.exerciseId === o.exerciseId));
    expect(other).toBeTruthy();
    const chosen = await tool(h, access, 'choose_exercise', { slotCode: session.slotCode, key: ex.key, exerciseId: other.exerciseId });
    expect(chosen.isError).toBe(false);
    expect(chosen.data.accepted).toBe(true);
    const after = (await tool(h, access, 'get_plan')).data.sessions.find((x: any) => x.slotCode === session.slotCode);
    expect(after.exercises.find((e: any) => e.key === ex.key).exerciseId).toBe(other.exerciseId);
    // Shown in the app with Undo.
    const ai = await h.call('GET', '/v1/me/ai', { token: acc.token });
    expect(ai.json.changes[0].summary).toContain(other.name);
    expect(ai.json.connections).toHaveLength(1);
    expect((await h.call('POST', `/v1/me/ai/changes/${chosen.data.changeId}/undo`, { token: acc.token })).status).toBe(200);
    const undone = (await tool(h, access, 'get_plan')).data.sessions.find((x: any) => x.slotCode === session.slotCode);
    expect(undone.exercises.find((e: any) => e.key === ex.key).exerciseId).toBe(ex.exerciseId);
    expect((await h.call('POST', `/v1/me/ai/changes/${chosen.data.changeId}/undo`, { token: acc.token })).status).toBe(409);
  });

  it('keeps a chosen exercise when the plan is rebuilt', async () => {
    const { h } = await setup();
    const { access } = await connect(h);
    const session = (await tool(h, access, 'get_plan')).data.sessions[0];
    const ex = session.exercises.find((e: any) => e.role !== 'conditioning');
    const options = (await tool(h, access, 'find_exercises', { slotCode: session.slotCode, key: ex.key })).data.exercises as any[];
    const other = options.find((o) => !session.exercises.some((e: any) => e.exerciseId === o.exerciseId));
    expect((await tool(h, access, 'choose_exercise', { slotCode: session.slotCode, key: ex.key, exerciseId: other.exerciseId })).data.accepted).toBe(true);
    expect((await tool(h, access, 'update_schedule', { sessionMinutes: 75 })).isError).toBe(false);
    const ids = (await tool(h, access, 'get_plan')).data.sessions.flatMap((s: any) => s.exercises.map((e: any) => e.exerciseId));
    expect(ids).toContain(other.exerciseId);
    expect((await tool(h, access, 'get_overview')).data.chosenExercises[0].exerciseId).toBe(other.exerciseId);
  });

  it('refuses exercises that are not approved, not possible here, or train a different movement, with allowed options', async () => {
    const { h } = await setup();
    const { access } = await connect(h);
    const plan = (await tool(h, access, 'get_plan')).data;
    const session = plan.sessions[0];
    const ex = session.exercises.find((e: any) => e.role !== 'conditioning');
    const unknown = await tool(h, access, 'choose_exercise', { slotCode: session.slotCode, key: ex.key, exerciseId: 'made_up_super_curl' });
    expect(unknown.isError).toBe(true);
    expect(JSON.parse(unknown.text).reason).toContain('approved');
    expect(JSON.parse(unknown.text).closestAllowed.length).toBeGreaterThan(0);
    // A different movement: any allowed exercise from another pattern.
    const all = (await tool(h, access, 'find_exercises', {})).data.exercises as any[];
    const wrong = all.find((o) => !(ex.muscles as string[]).some((m) => o.muscles.includes(m)) && !session.exercises.some((e: any) => e.exerciseId === o.exerciseId));
    const diff = await tool(h, access, 'choose_exercise', { slotCode: session.slotCode, key: ex.key, exerciseId: wrong.exerciseId });
    expect(diff.isError).toBe(true);
    expect(JSON.parse(diff.text).reason).toMatch(/different movement|already/);
    // Needs equipment the gym doesn't have (no cable station saved).
    const cable = (await tool(h, access, 'find_exercises', { search: 'cable', includeNotAllowed: true })).data.exercises as any[];
    const blocked = cable.find((o) => !o.allowed);
    expect(blocked.notAllowedBecause).toContain('equipment');
    const kit = await tool(h, access, 'choose_exercise', { slotCode: session.slotCode, key: ex.key, exerciseId: blocked.exerciseId });
    expect(JSON.parse(kit.text).reason).toContain('equipment');
  });

  it('changes the schedule and goals through the plan rules, and undo puts them back', async () => {
    const { h, acc } = await setup();
    const { access } = await connect(h);
    const r = await tool(h, access, 'update_schedule', { trainingDays: ['monday', 'wednesday', 'friday'], sessionMinutes: 45 });
    expect(r.isError).toBe(false);
    const o = (await tool(h, access, 'get_overview')).data;
    expect(o.trainingDays).toEqual(['monday', 'wednesday', 'friday']);
    expect(o.sessionMinutes).toBe(45);
    const plan = (await tool(h, access, 'get_plan')).data;
    expect(plan.sessions.flatMap((s: any) => s.days).sort()).toEqual(['friday', 'monday', 'wednesday']);
    const g = await tool(h, access, 'update_goals', { priorityAreas: ['arms'] });
    expect((await tool(h, access, 'get_overview')).data.priorityAreas).toEqual([{ area: 'arms', label: expect.any(String) }]);
    await h.call('POST', `/v1/me/ai/changes/${g.data.changeId}/undo`, { token: acc.token });
    await h.call('POST', `/v1/me/ai/changes/${r.data.changeId}/undo`, { token: acc.token });
    const back = (await tool(h, access, 'get_overview')).data;
    expect(back.trainingDays).toHaveLength(7);
    expect(back.sessionMinutes).toBe(60);
    expect(back.priorityAreas).toEqual([]);
    expect((await tool(h, access, 'update_schedule', { usualPlace: 'gym', sessionMinutes: 5 })).isError).toBe(true);
  });

  it('pain pauses an exercise and similar ones; undo brings it back', async () => {
    const { h, acc } = await setup();
    const { access } = await connect(h);
    const before = (await tool(h, access, 'get_plan')).data;
    const ex = before.sessions[0].exercises[0];
    const p = await tool(h, access, 'report_pain', { exerciseId: ex.exerciseId, note: 'left shoulder' });
    expect(p.isError).toBe(false);
    const ids = (await tool(h, access, 'get_plan')).data.sessions.flatMap((s: any) => s.exercises.map((e: any) => e.exerciseId));
    expect(ids).not.toContain(ex.exerciseId);
    expect((await tool(h, access, 'get_overview')).data.activeLimits[0]).toMatchObject({ kind: 'pain_injury', note: 'left shoulder' });
    await h.call('POST', `/v1/me/ai/changes/${p.data.changeId}/undo`, { token: acc.token });
    const again = (await tool(h, access, 'get_plan')).data.sessions.flatMap((s: any) => s.exercises.map((e: any) => e.exerciseId));
    expect(again).toContain(ex.exerciseId);
  });

  it('stops working when the app is disconnected or the connector is turned off', async () => {
    const { h, acc } = await setup();
    const a = await connect(h);
    const grants = (await h.call('GET', '/v1/me/ai', { token: acc.token })).json.connections;
    expect((await h.call('DELETE', `/v1/me/ai/connections/${grants[0].id}`, { token: acc.token })).status).toBe(200);
    expect((await rpc(h, a.access, 'tools/list')).status).toBe(401);
    expect((await token(h, { grant_type: 'refresh_token', refresh_token: a.refresh, client_id: a.client })).status).toBe(400);
    const b = await connect(h);
    await h.call('PUT', '/v1/me/ai', { token: acc.token, body: { enabled: false } });
    expect((await rpc(h, b.access, 'tools/list')).status).toBe(401);
  });

  it('an assistant token cannot reach the app’s own API', async () => {
    const { h } = await setup();
    const { access } = await connect(h);
    expect((await h.call('GET', '/v1/me/profile', { token: access })).status).toBe(401);
    expect((await h.call('GET', '/v1/admin/accounts', { token: access })).status).toBe(401);
  });

  it('account deletion removes connections and changes', async () => {
    const { h, acc } = await setup();
    await connect(h);
    expect((await h.call('DELETE', '/v1/me/account', { token: acc.token, body: { confirm: 'DELETE', number: NUMBER } })).status).toBe(200);
    for (const t of ['oauth_grants', 'oauth_tokens', 'ai_changes', 'exercise_pins']) {
      expect((h.db.sqlite.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE account_id = ?`).get(acc.id) as { n: number }).n).toBe(0);
    }
  });
});

describe('AI connector: extra exercises (D-46)', () => {
  it('adds a wrist curl at the end of a session as a short finisher, previews without saving, and undoes', async () => {
    const { h, acc } = await setup();
    const { access } = await connect(h);
    const session = (await tool(h, access, 'get_plan')).data.sessions[0];
    const preview = await tool(h, access, 'add_extra_exercise', { slotCode: session.slotCode, exerciseId: 'dumbbell_wrist_curl', preview: true });
    expect(preview.data).toMatchObject({ accepted: true, saved: false, dose: { sets: 2, reps: '12-20' } });
    expect((await tool(h, access, 'get_plan')).data.sessions[0].exercises.some((e: any) => e.exerciseId === 'dumbbell_wrist_curl')).toBe(false);

    const added = await tool(h, access, 'add_extra_exercise', { slotCode: session.slotCode, exerciseId: 'dumbbell_wrist_curl' });
    expect(added.isError).toBe(false);
    // Only the gym has dumbbells in this kit, so home is skipped with the reason.
    expect(added.data.added.map((x: any) => x.place)).toEqual(['gym']);
    expect(added.data.skipped[0].place).toBe('home');
    const after = (await tool(h, access, 'get_plan')).data.sessions[0].exercises;
    const last = after[after.length - 1];
    expect(last).toMatchObject({ exerciseId: 'dumbbell_wrist_curl', sets: 2 });
    expect(after.filter((e: any) => e.exerciseId === 'dumbbell_wrist_curl')).toHaveLength(1);

    // The same exercise twice, or a third extra, is refused.
    expect((await tool(h, access, 'add_extra_exercise', { slotCode: session.slotCode, exerciseId: 'dumbbell_wrist_curl', place: 'gym' })).text).toContain('already in');
    expect((await tool(h, access, 'add_extra_exercise', { slotCode: session.slotCode, exerciseId: 'barbell_wrist_curl', place: 'gym' })).isError).toBe(false);
    expect((await tool(h, access, 'add_extra_exercise', { slotCode: session.slotCode, exerciseId: 'dumbbell_reverse_wrist_curl', place: 'gym' })).text).toContain('already has 2 extras');

    // Undo in the app takes it out again.
    expect((await h.call('POST', `/v1/me/ai/changes/${added.data.changeIds[0]}/undo`, { token: acc.token })).status).toBe(200);
    const undone = (await tool(h, access, 'get_plan')).data.sessions[0].exercises;
    expect(undone.some((e: any) => e.exerciseId === 'dumbbell_wrist_curl')).toBe(false);
    expect(undone.some((e: any) => e.exerciseId === 'barbell_wrist_curl')).toBe(true);
    // Removing works too, and its undo puts it back.
    const removed = await tool(h, access, 'remove_extra_exercise', { slotCode: session.slotCode, exerciseId: 'barbell_wrist_curl' });
    expect((await tool(h, access, 'get_plan')).data.sessions[0].exercises.some((e: any) => e.exerciseId === 'barbell_wrist_curl')).toBe(false);
    await h.call('POST', `/v1/me/ai/changes/${removed.data.changeIds[0]}/undo`, { token: acc.token });
    expect((await tool(h, access, 'get_plan')).data.sessions[0].exercises.some((e: any) => e.exerciseId === 'barbell_wrist_curl')).toBe(true);
  });

  it('refuses main lifts and missing equipment; drops extras first when time is short', async () => {
    const { h, acc } = await setup();
    const { access } = await connect(h);
    const session = (await tool(h, access, 'get_plan')).data.sessions[0];
    const main = await tool(h, access, 'add_extra_exercise', { slotCode: session.slotCode, exerciseId: 'barbell_back_squat' });
    expect(main.isError).toBe(true);
    expect(main.text).toContain('Only accessory exercises');
    expect((await tool(h, access, 'add_extra_exercise', { slotCode: session.slotCode, exerciseId: 'ez_bar_reverse_curl' })).text).toContain('Not added');
    // A Smith row needs a Smith machine this gym does not have.
    const plan = (await tool(h, access, 'get_plan')).data;
    const row = plan.sessions.flatMap((s: any) => s.exercises.map((e: any) => ({ ...e, slotCode: s.slotCode }))).find((e: any) => e.movement === 'horizontal_pull' || /row/i.test(e.name));
    if (row) expect(JSON.parse((await tool(h, access, 'choose_exercise', { slotCode: row.slotCode, key: row.key, exerciseId: 'smith_machine_bent_over_row' })).text).accepted).toBe(false);

    expect((await tool(h, access, 'add_extra_exercise', { slotCode: session.slotCode, exerciseId: 'dumbbell_wrist_curl', place: 'gym' })).isError).toBe(false);
    // Short on time: the extra goes before any planned work.
    const today = (await h.call('GET', '/v1/me/today', { token: acc.token })).json;
    if (today.workout?.slotCode === session.slotCode || today.slotCode === session.slotCode) {
      expect((await tool(h, access, 'adjust_today', { minutes: 30 })).isError).toBe(false);
      const short = (await h.call('GET', '/v1/me/today', { token: acc.token })).json;
      expect(short.workout.items.some((i: any) => i.exerciseId === 'dumbbell_wrist_curl')).toBe(false);
    }
  });
});

describe('AI connector: working weights (D-47) and previews', () => {
  it('saves a current weight in the app’s convention, uses it for the first suggestion, and undoes', async () => {
    const { h, acc } = await setup();
    const { access } = await connect(h);
    const today = (await h.call('GET', '/v1/me/today', { token: acc.token })).json;
    const bar = today.workout.items.find((i: any) => i.exerciseId === 'flat_dumbbell_press');
    expect(bar.suggestedLoadKg).toBeNull();
    const saved = await tool(h, access, 'set_working_weight', { exerciseId: bar.exerciseId, weightKg: 30, reps: 8 });
    expect(saved.data).toMatchObject({ savedKg: 30, savedAs: 'per dumbbell', reps: 8 });
    const after = (await h.call('GET', '/v1/me/today', { token: acc.token })).json.workout.items.find((i: any) => i.key === bar.key);
    expect(after.suggestedLoadKg).toBeGreaterThanOrEqual(28);
    expect(after.suggestedLoadKg).toBeLessThanOrEqual(32);
    // Barbell plates per side: both sides plus the 20 kg bar.
    expect((await tool(h, access, 'set_working_weight', { exerciseId: 'barbell_bench_press', weightKg: 40, reps: 6, loadType: 'per_side' })).data.savedKg).toBe(100);
    // Dumbbells are stored per dumbbell: a 40 kg total for a two-dumbbell curl is 20 each.
    expect((await tool(h, access, 'set_working_weight', { exerciseId: 'dumbbell_curl', weightKg: 40, reps: 10, loadType: 'total' })).data.savedKg).toBe(20);
    expect((await tool(h, access, 'set_working_weight', { exerciseId: 'push_up', weightKg: 10, reps: 10 })).isError).toBe(true);
    await h.call('POST', `/v1/me/ai/changes/${saved.data.changeId}/undo`, { token: acc.token });
    const undone = (await h.call('GET', '/v1/me/today', { token: acc.token })).json.workout.items.find((i: any) => i.key === bar.key);
    expect(undone.suggestedLoadKg).toBe(bar.suggestedLoadKg);
  });

  it('choose_exercise with preview checks without saving', async () => {
    const { h } = await setup();
    const { access } = await connect(h);
    const session = (await tool(h, access, 'get_plan')).data.sessions[0];
    const ex = session.exercises.find((e: any) => e.role !== 'conditioning');
    const other = ((await tool(h, access, 'find_exercises', { slotCode: session.slotCode, key: ex.key })).data.exercises as any[]).find((o) => !session.exercises.some((e: any) => e.exerciseId === o.exerciseId));
    const p = await tool(h, access, 'choose_exercise', { slotCode: session.slotCode, key: ex.key, exerciseId: other.exerciseId, preview: true });
    expect(p.data).toMatchObject({ accepted: true, saved: false });
    expect((await tool(h, access, 'get_plan')).data.sessions[0].exercises.find((e: any) => e.key === ex.key).exerciseId).toBe(ex.exerciseId);
  });
});

describe('AI connector: round 2 fixes (D-48)', () => {
  it('weeks start on the chosen day in both views, and days before the plan starts are not planned', async () => {
    const { h, acc } = await setup();
    const { access } = await connect(h);
    expect((await tool(h, access, 'update_schedule', { weekStartsOn: 'saturday' })).data.ok).toBe(true);
    const row = h.db.sqlite.prepare("SELECT id, start_date FROM programs WHERE account_id = ? AND status = 'active'").get(acc.id) as { id: string; start_date: string };
    const start = addDays(row.start_date, 3);
    h.db.sqlite.prepare('UPDATE programs SET start_date = ? WHERE id = ?').run(start, row.id);
    const p = (await tool(h, access, 'get_progress')).data;
    expect(p.weekStartsOn).toBe('saturday');
    expect(isoWeekday(p.thisWeek.weekStart)).toBe(5);
    expect(p.lastSixWeeks[0].weekStart).toBe(p.thisWeek.weekStart);
    for (const w of p.lastSixWeeks) expect(isoWeekday(w.weekStart)).toBe(5);
    const profile = (await h.call('GET', '/v1/me/profile', { token: acc.token })).json.profile;
    const expected = [0, 1, 2, 3, 4, 5, 6].map((d) => addDays(p.thisWeek.weekStart, d)).filter((d) => d >= start && profile.weekdays.includes(isoWeekday(d))).length;
    expect(p.thisWeek.sessions.planned).toBe(expected);
    // Every muscle the plan trains is listed, and every muscle of a priority area is marked.
    expect(p.thisWeek.muscles.map((m: any) => m.target)).toEqual(expect.arrayContaining(['triceps', 'side_delts']));
  });

  it('find_exercises pages with total, truncated and a cursor', async () => {
    const { h } = await setup();
    const { access } = await connect(h);
    const first = (await tool(h, access, 'find_exercises', { limit: 5 })).data;
    expect(first.returned).toBe(5);
    expect(first.total).toBeGreaterThan(5);
    expect(first.truncated).toBe(true);
    const next = (await tool(h, access, 'find_exercises', { limit: 5, cursor: first.nextCursor })).data;
    expect(next.exercises[0].exerciseId).not.toBe(first.exercises[0].exerciseId);
    const all = (await tool(h, access, 'find_exercises', { limit: 100 })).data;
    expect(all.returned).toBe(Math.min(100, all.total));
  });

  it('add_extra_exercise: a main lift gets a next step, closest options skip the session, and length is kept', async () => {
    const { h } = await setup();
    const { access } = await connect(h);
    const plan = (await tool(h, access, 'get_plan')).data;
    const s0 = plan.sessions[0];
    const main = await tool(h, access, 'add_extra_exercise', { slotCode: s0.slotCode, exerciseId: 'barbell_back_squat' });
    expect(main.isError).toBe(true);
    expect(JSON.parse(main.text).reason).toMatch(/choose_exercise to put it in place of|Add the .* priority with update_goals|No planned movement/);
    const twice = await tool(h, access, 'add_extra_exercise', { slotCode: s0.slotCode, exerciseId: s0.exercises.find((e: any) => e.role === 'accessory')?.exerciseId ?? 'dumbbell_curl', place: 'gym' });
    if (twice.isError) for (const o of JSON.parse(twice.text).closestAllowed) expect(s0.exercises.map((e: any) => e.exerciseId)).not.toContain(o.exerciseId);
    // A 15-minute session has no room: refused, then accepted with allowLonger.
    await tool(h, access, 'update_schedule', { sessionMinutes: 15 });
    const short = (await tool(h, access, 'get_plan')).data.sessions[0];
    const over = await tool(h, access, 'add_extra_exercise', { slotCode: short.slotCode, exerciseId: 'dumbbell_wrist_curl', place: 'gym' });
    expect(over.isError).toBe(true);
    expect(JSON.parse(over.text).reason).toMatch(/past the 15-min session length/);
    const ok = await tool(h, access, 'add_extra_exercise', { slotCode: short.slotCode, exerciseId: 'dumbbell_wrist_curl', place: 'gym', allowLonger: true, preview: true });
    expect(ok.data.added[0].overSessionLength).toBe(true);
  });

  it('previews on add_limit, update_goals and update_schedule save nothing and show the changes', async () => {
    const { h, acc } = await setup();
    const { access } = await connect(h);
    const before = (await tool(h, access, 'get_plan')).data;
    const lim = (await tool(h, access, 'add_limit', { kind: 'avoid_heavy_straining', duration: 'ongoing', preview: true })).data;
    expect(lim).toMatchObject({ preview: true, saved: false });
    expect(lim.changedSessions.length).toBeGreaterThan(0);
    const goals = (await tool(h, access, 'update_goals', { priorityAreas: ['glutes'], preview: true })).data;
    expect(goals.saved).toBe(false);
    const sched = (await tool(h, access, 'update_schedule', { trainingDays: ['monday', 'wednesday', 'friday'], preview: true })).data;
    expect(sched.splitChanges).toBe(true);
    expect(sched.sessionsAfter).toHaveLength(3);
    expect((await tool(h, access, 'get_plan')).data).toEqual(before);
    expect((await h.call('GET', '/v1/me/profile', { token: acc.token })).json.restrictions.filter((r: any) => r.status === 'active')).toHaveLength(0);
    expect((await tool(h, access, 'list_changes')).data.changes ?? []).toHaveLength(0);
  });

  it('saved weights can be listed and cleared, with undo', async () => {
    const { h, acc } = await setup();
    const { access } = await connect(h);
    await tool(h, access, 'set_working_weight', { exerciseId: 'flat_dumbbell_press', weightKg: 30, reps: 8 });
    const list = (await tool(h, access, 'list_working_weights')).data.weights;
    expect(list).toEqual([expect.objectContaining({ exerciseId: 'flat_dumbbell_press', kg: 30, savedAs: 'per dumbbell', reps: 8, inUse: true })]);
    const cleared = (await tool(h, access, 'clear_working_weight', { exerciseId: 'flat_dumbbell_press' })).data;
    expect((await tool(h, access, 'list_working_weights')).data.weights).toEqual([]);
    await h.call('POST', `/v1/me/ai/changes/${cleared.changeId}/undo`, { token: acc.token });
    expect((await tool(h, access, 'list_working_weights')).data.weights).toHaveLength(1);
  });

  it('plan says per side for one-side work and slow controlled reps for core stability', async () => {
    const { h } = await setup();
    const { access } = await connect(h);
    const all = (await tool(h, access, 'get_plan')).data.sessions.flatMap((s: any) => s.exercises);
    for (const e of all.filter((x: any) => x.perSide && x.reps)) expect(e.reps).toMatch(/per side$/);
    for (const e of all.filter((x: any) => x.effort === 'slow, controlled reps')) expect(e.repsInReserve).toBeNull();
  });
});
