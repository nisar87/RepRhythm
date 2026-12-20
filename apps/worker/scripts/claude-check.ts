/**
 * Live check of the Claude program path on a test account:
 * onboarding → template → prepare (Claude) → reuse on repeat → routine flows make no calls.
 * BASE=... NUMBER=... tsx scripts/claude-check.ts
 */
const BASE = process.env.BASE!;
let token = '';
async function call(method: string, path: string, body?: unknown) {
  const t0 = Date.now();
  const res = await fetch(BASE + '/v1' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = (await res.json().catch(() => null)) as any;
  return { status: res.status, json, ms: Date.now() - t0 };
}
token = (await call('POST', '/auth/enter', { number: process.env.NUMBER })).json.token;
await call('POST', '/me/name', { preferredName: 'Tester' });
const put = await call('PUT', '/me/profile', {
  expectedRevision: 0,
  profile: { ageYears: 34, goals: ['muscle_gain', 'strength'], primaryGoal: 'muscle_gain', focusAreas: [], startingPoint: null, experience: 'experienced', yearsTrained: 7, weekdays: [0, 1, 3, 4, 5], sessionMinutes: 60, defaultSetting: 'gym', timeZone: 'Asia/Karachi', units: 'metric', baselineActivity: null, heightCm: null, weightKg: null, equationSex: null },
  equipment: [
    { setting: 'gym', items: ['bodyweight','floor_mat','flat_bench','adjustable_bench','dumbbell','barbell','ez_bar','weight_plate','squat_rack','cable_station','smith_machine','leg_press','hack_squat','leg_extension','lying_leg_curl','seated_leg_curl','hip_thrust_machine','hip_abduction_machine','standing_calf_raise_machine','chest_press_machine','incline_chest_press_machine','pec_deck','shoulder_press_machine','lat_pulldown','seated_row_machine','chest_supported_row_machine','assisted_pullup_machine','back_extension_bench','pullup_bar','dip_station','treadmill','stationary_bike'], bandLevels: { mini: [], long: [] } },
    { setting: 'home', items: ['bodyweight','floor_mat','wall','chair','mini_loop_band','long_loop_band'], bandLevels: { mini: ['light','medium','heavy'], long: ['red','black'] } },
  ],
  restrictions: [{ code: 'avoid_heavy_straining', duration: 'ongoing', note: null, clinicianProvided: false }],
});
console.log('onboarding:', put.status, put.json?.programSource);
const prep = await call('POST', '/me/programs/prepare', { force: false });
console.log('prepare (background):', prep.status, `${prep.ms}ms`, JSON.stringify(prep.json));
// Poll until the background job stores a Claude program (or gives up on the template).
let p: any = null;
const t0 = Date.now();
while (Date.now() - t0 < 300_000) {
  await new Promise((r) => setTimeout(r, 10_000));
  const prog = await call('GET', '/me/program').catch(() => null);
  p = prog?.json?.program ?? prog?.json;
  if (p?.source && p.source !== 'template') break;
}
console.log(`waited ${Math.round((Date.now() - t0) / 1000)}s`);
console.log('program source:', p?.source, '| model:', p?.model, '| weeks:', p?.body?.blockWeeks, '| slots:', p?.body?.slots?.map((s: any) => `${s.title}(${s.items.length})`).join(', '));
console.log('summary:', p?.body?.summary);
const ids = (p?.body?.slots ?? []).flatMap((s: any) => s.items.map((i: any) => i.gymExerciseId)).filter(Boolean);
console.log('straining lifts present:', ids.filter((x: string) => /barbell_back_squat|barbell_deadlift|trap_bar|barbell_bench|overhead_press|leg_press|hack_squat/.test(x)).join(',') || 'none');
const again = await call('POST', '/me/programs/prepare', { force: false, wait: true });
console.log('prepare again (should reuse, no call):', again.status, `${again.ms}ms`, JSON.stringify(again.json).slice(0, 160));
// Routine flows
const t = (await call('GET', '/me/today')).json;
console.log('today:', t.state, t.workout?.title, t.workout?.items?.map((i: any) => i.name).join(' | '));
if (t.workout) {
  await call('POST', `/me/days/${t.localDate}/adapt`, { setting: 'home', expectedRevision: t.workout.revision });
  await call('POST', `/me/days/${t.localDate}/adapt`, { minutesCap: 30, expectedRevision: t.workout.revision });
  const h = (await call('GET', '/me/today')).json;
  console.log('home+30min:', h.workout?.setting, h.workout?.estimatedMinutes + 'min', h.workout?.items?.map((i: any) => i.name).join(' | '));
}
if (!process.env.KEEP) await call('DELETE', '/me/account', { confirm: 'DELETE', number: process.env.NUMBER }).then((r) => console.log('cleanup:', JSON.stringify(r.json)));
