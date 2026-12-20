/**
 * Staging end-to-end for Claude-designed programs, on disposable accounts:
 *   setup → starter template saved → app asks for a personal plan (background)
 *   → status moves running → personal (or failed, starter kept) → Today uses the
 *   activated program with catalog names/cues → routine adjustments reuse it.
 * Writes template.json / claude.json / status.json per profile to OUT for
 * packages/planning/scripts/compare-programs.ts. Deletes its accounts at the end.
 *
 * BASE=… OWN=<owner number> OUT=dir PROFILES=owner6,home3,reject tsx scripts/claude-e2e.ts
 * Prints no numbers, names, tokens or prompts.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.BASE!;
const OUT = process.env.OUT ?? './claude-e2e';
const WANT = (process.env.PROFILES ?? 'owner6,home3').split(',');
type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any
async function call(method: string, path: string, body?: unknown, token?: string, ok = true): Promise<Json> {
  const r = await fetch(`${BASE}/v1${path}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as Json;
  if (ok && !r.ok) throw new Error(`${method} ${path}: ${r.status} ${j?.error?.code ?? ''}`);
  return { httpStatus: r.status, ...j };
}
let pass = 0;
let fail = 0;
const check = (name: string, cond: boolean, info?: unknown) => {
  if (cond) pass++;
  else fail++;
  console.log(cond ? 'PASS' : 'FAIL', name, cond || info === undefined ? '' : JSON.stringify(info));
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const owner = (await call('POST', '/auth/enter', { number: process.env.OWN })).token as string;
const wdKarachi = (new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' })).getDay() + 6) % 7;

async function profiles(): Promise<Record<string, { profile: Json; equipment: Json; restrictions: Json }>> {
  // Read-only copy of the owner's setup (profile, kit, limit codes). Nothing is written to the owner account.
  const own = await call('GET', '/me/profile', undefined, owner);
  const p = own.profile;
  return {
    owner6: {
      profile: { ...p, weekdays: p.weekdays },
      equipment: Object.values(own.equipment).filter(Boolean).map((e: Json) => ({ setting: e.setting, items: e.items, bandLevels: e.bandLevels })),
      restrictions: own.restrictions.filter((r: Json) => r.status === 'active').map((r: Json) => ({ code: r.code, duration: r.duration, note: null, clinicianProvided: false })),
    },
    home3: {
      profile: {
        ageYears: 30, goals: ['muscle_gain', 'fat_loss'], primaryGoal: 'muscle_gain', focusAreas: [], startingPoint: null, experience: 'beginner', yearsTrained: 0,
        // Today is always a training day so the Today checks have a workout.
        weekdays: [...new Set([wdKarachi, (wdKarachi + 2) % 7, (wdKarachi + 4) % 7])].sort(), sessionMinutes: 45, defaultSetting: 'home',
        timeZone: 'Asia/Karachi', units: 'metric', baselineActivity: null, heightCm: null, weightKg: null, equationSex: null,
      },
      equipment: [{ setting: 'home', items: ['bodyweight', 'floor_mat', 'wall', 'chair', 'mini_loop_band'], bandLevels: { mini: ['light', 'medium', 'heavy'], long: [] } }],
      restrictions: [],
    },
  };
}
const withReject = (all: Awaited<ReturnType<typeof profiles>>) => ({ ...all, reject: all.home3! });

async function run(tag: string, setup: { profile: Json; equipment: Json; restrictions: Json }) {
  console.log(`\n== ${tag}`);
  const dir = `${OUT}/${tag}`;
  mkdirSync(dir, { recursive: true });
  const num = (await call('POST', '/admin/accounts', { label: 'E2E fix test' }, owner)).number;
  const t = (await call('POST', '/auth/enter', { number: num })).token as string;
  await call('POST', '/me/name', { preferredName: 'Test' }, t);
  const put = await call('PUT', '/me/profile', { expectedRevision: 0, profile: setup.profile, equipment: setup.equipment, restrictions: setup.restrictions }, t);
  const tpl = (await call('GET', '/me/program', undefined, t)).program;
  check(`${tag}: setup saves a working starter plan`, tpl?.source === 'template', { source: tpl?.source, put: put.programSource });
  writeFileSync(`${dir}/template.json`, JSON.stringify(tpl.body, null, 1));
  const s0 = await call('GET', '/me/programs/status', undefined, t);
  check(`${tag}: status before design is not_started (accurate, not "personalising")`, s0.state === 'not_started', s0);

  if (tag === 'reject') {
    // Real Claude call, real validator: the proposal gets an unknown exercise id (staging-only switch).
    const r = await call('POST', '/me/programs/prepare', { force: true, wait: true, rejectForTest: true }, t, false);
    const after = (await call('GET', '/me/program', undefined, t)).program;
    const st = await call('GET', '/me/programs/status', undefined, t);
    const today = await call('GET', '/me/today', undefined, t);
    console.log(`   rejected: status=${r.status} reason=${r.reason}; app status ${st.state}: "${st.message}"`);
    check('reject: validation rejection keeps the starter plan', after.id === tpl.id && after.source === 'template', { source: after.source });
    check('reject: status says it failed, in plain words, with retry', st.state === 'failed' && !!st.message && st.canRetry === true, st);
    check('reject: Today still has the starter workout', today.workout?.programId === tpl.id, today.workout?.programId);
    writeFileSync(`${dir}/status.json`, JSON.stringify({ prepare: r, final: st }, null, 1));
    return;
  }
  // What the app does on Today: ask once, then poll status.
  const started = await call('POST', '/me/programs/prepare', { force: false }, t);
  check(`${tag}: prepare starts in the background`, started.httpStatus === 202, started);
  const seen: string[] = [];
  const t0 = Date.now();
  let st: Json = null;
  while (Date.now() - t0 < 420_000) {
    await sleep(8000);
    st = await call('GET', '/me/programs/status', undefined, t, false);
    if (seen[seen.length - 1] !== st.state) seen.push(st.state);
    if (st.state === 'personal' || st.state === 'failed') break;
  }
  const secs = Math.round((Date.now() - t0) / 1000);
  console.log(`   status path: ${seen.join(' → ')} after ${secs}s; message: "${st?.message}"${st?.reason ? ` (reason ${st.reason})` : ''}`);
  writeFileSync(`${dir}/status.json`, JSON.stringify({ seen, secs, final: st }, null, 1));
  check(`${tag}: status showed running while designing`, seen.includes('running') || seen[0] === 'personal', seen);
  const prog = (await call('GET', '/me/program', undefined, t)).program;
  const today = await call('GET', '/me/today', undefined, t);
  const w = today.workout;
  if (st?.state === 'personal') {
    check(`${tag}: staging activated the Claude-designed program`, prog.source === 'claude' && prog.id !== tpl.id, { source: prog.source });
    console.log(`   activated: ${prog.id} source=${prog.source} model=${prog.model} prompt=${prog.promptVersion} guidance=${prog.body.guidanceVersion}`);
    writeFileSync(`${dir}/claude.json`, JSON.stringify({ ...prog.body, model: prog.model, promptVersion: prog.promptVersion }, null, 1));
    check(`${tag}: rationale cites guidance`, (prog.body.rationale ?? []).length > 0 && prog.body.rationale.every((r: Json) => r.evidence.length > 0), prog.body.rationale);
    check(`${tag}: Today runs the Claude program`, !!w && w.programId === prog.id, { today: w?.programId, prog: prog.id });
  } else {
    check(`${tag}: on failure the starter plan stays active`, prog.source === 'template' && prog.id === tpl.id && !!w, { source: prog.source });
    check(`${tag}: failure status has a message and reason`, st?.state === 'failed' && !!st.message && !!st.reason, st);
  }
  if (w) {
    const lifts = w.items.filter((i: Json) => i.role !== 'warmup');
    check(`${tag}: Today items carry catalog names, cues and illustrations`, lifts.every((i: Json) => i.name && i.cues.length > 0) && lifts.some((i: Json) => i.pose), lifts.map((i: Json) => [i.exerciseId, !!i.pose, i.cues.length]));
    console.log(`   Today: ${w.title} · ${w.estimatedMinutes} min · ${lifts.map((i: Json) => i.name).join(' | ')}`);
  }
  const why = await call('GET', '/me/plan/why', undefined, t);
  check(`${tag}: Why shows the same source and program`, why.program.id === prog.id && why.source === prog.source, { why: why.source, prog: prog.source });
  writeFileSync(`${dir}/why.json`, JSON.stringify({ source: why.source, rationale: why.rationale, coverage: why.coverage, sessions: why.sessions, lines: why.lines }, null, 1));
  if (why.source === 'claude') {
    const text = why.rationale.map((r: Json) => `${r.change} ${r.why}`).join(' ');
    check(`${tag}: Designed-for-you text states no counts`, !/\d/.test(text), text);
    // Every displayed fact agrees with the chart computed from the same saved plan.
    const chart = new Map<string, number>();
    for (const c of why.coverage) { chart.set(c.key, c.sets); for (const part of c.parts ?? []) chart.set(part.key, part.sets); }
    const facts = why.rationale.flatMap((r: Json) => r.facts);
    const mismatched = facts.filter((f: Json) => chart.has(f.key) && chart.get(f.key) !== f.sets);
    check(`${tag}: rationale facts match the weekly chart`, facts.length > 0 && mismatched.length === 0, { facts: facts.length, mismatched });
    const planIds = new Set(prog.body.slots.flatMap((sl: Json) => sl.items.flatMap((i: Json) => [i.gymExerciseId, i.homeExerciseId])));
    check(`${tag}: rationale pictures are exercises in the plan`, why.rationale.every((r: Json) => r.exercises.every((x: Json) => planIds.has(x.id) && x.pose)), why.rationale.map((r: Json) => r.exercises.map((x: Json) => x.id)));
  }

  // Routine adjustments reuse the saved program (no new design).
  const before = prog.id;
  if (w) {
    await call('POST', `/me/days/${today.localDate}/adapt`, { minutesCap: 30, expectedRevision: w.revision }, t);
    const v = await call('GET', '/me/today', undefined, t);
    const item = v.workout.items.find((i: Json) => i.role !== 'warmup');
    check(`${tag}: shortening keeps the session within 30 min`, v.workout.estimatedMinutes <= 30, v.workout.estimatedMinutes);
    // Swap the first exercise that has an approved alternative.
    let opts: Json = { options: [] };
    for (const it of v.workout.items.filter((i: Json) => i.role !== 'warmup')) {
      opts = await call('GET', `/me/days/${today.localDate}/swap-options?itemKey=${encodeURIComponent(it.key)}`, undefined, t, false);
      if (opts.options?.length) { item.key = it.key; item.exerciseId = it.exerciseId; break; }
    }
    if (opts.options?.length) {
      const pick = opts.options[0];
      await call('POST', `/me/days/${today.localDate}/swap`, { itemKey: item.key, exerciseId: pick.id, expectedRevision: v.workout.revision }, t, false);
      const reopened = await call('GET', '/me/today', undefined, t);
      const swapped = reopened.workout.items.find((i: Json) => i.exerciseId === pick.id);
      check(`${tag}: swap shows the chosen exercise with its own name, cues and picture`, !!swapped && swapped.name === pick.name && swapped.cues.length > 0 && !!swapped.pose, { pick: pick.id, got: swapped?.exerciseId });
      const again2 = await call('GET', '/me/today', undefined, t);
      check(`${tag}: reopening Today shows the same adjusted session`, JSON.stringify(again2.workout.items.map((i: Json) => [i.exerciseId, i.sets])) === JSON.stringify(reopened.workout.items.map((i: Json) => [i.exerciseId, i.sets])));
    } else check(`${tag}: some exercise today has an approved swap`, false);
  }
  const cur = await call('GET', '/me/profile', undefined, t);
  const moved = { ...cur.profile, weekdays: cur.profile.weekdays.map((d: number) => d) };
  // Same number of days, one moved: the builder absorbs it.
  const free = [0, 1, 2, 3, 4, 5, 6].find((d) => !moved.weekdays.includes(d));
  if (free !== undefined) moved.weekdays = [...moved.weekdays.filter((d: number) => d !== moved.weekdays.find((x: number) => x !== wdKarachi)), free].sort();
  await call('PUT', '/me/profile', { expectedRevision: cur.revision, profile: moved, equipment: Object.values(cur.equipment).filter(Boolean).map((e: Json) => ({ setting: e.setting, items: e.items, bandLevels: e.bandLevels })), restrictions: setup.restrictions }, t);
  const again = await call('POST', '/me/programs/prepare', { force: false, wait: true }, t);
  const after = (await call('GET', '/me/program', undefined, t)).program;
  const st2 = await call('GET', '/me/programs/status', undefined, t);
  check(`${tag}: shorten, swap and a moved weekday keep the same program`, after.id === before, { before, after: after.id });
  check(`${tag}: asking again reuses it without a new design`, st?.state === 'personal' ? again.status === 'reused' : again.status === 'template', again);
  check(`${tag}: status unchanged after routine changes`, st2.state === st?.state, st2);
}

const all = withReject(await profiles());
try {
  for (const tag of WANT) await run(tag, all[tag]!);
} finally {
  const list = (await call('GET', '/admin/accounts', undefined, owner)).accounts as Json[];
  const mine = list.filter((a) => a.label === 'E2E fix test' && a.role === 'user');
  for (const a of mine) {
    const { number } = await call('POST', `/admin/accounts/${a.id}/replace-number`, undefined, owner);
    const tt = (await call('POST', '/auth/enter', { number })).token;
    await call('DELETE', '/me/account', { confirm: 'DELETE', number }, tt);
  }
  if (!process.env.KEEP) console.log(`\ncleanup: deleted ${mine.length} test account(s)`);
  console.log(`${pass} passed, ${fail} failed`);
}
