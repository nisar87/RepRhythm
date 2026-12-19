/**
 * API smoke test of the core loop against a running Worker.
 * BASE=http://localhost:8787 BOOTSTRAP_CODE=... tsx scripts/smoke.ts
 * Covers: bootstrap → enter → name → onboarding → Today → start → log → finish,
 * then a "second phone" entering the same number sees the same profile and history.
 */
const BASE = process.env.BASE ?? 'http://localhost:8787';
let failures = 0;
function check(cond: unknown, label: string) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}`);
  if (!cond) failures++;
}
async function call(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => null)) as any;
  if (!res.ok) console.log(`   ${method} ${path} → ${res.status} ${JSON.stringify(json)}`);
  return { status: res.status, json };
}

const boot = await call('POST', '/v1/admin/bootstrap', { code: process.env.BOOTSTRAP_CODE, label: 'Owner' });
let number: string = boot.json?.number;
if (!number) {
  number = process.env.NUMBER ?? '';
  if (!number) throw new Error('bootstrap unavailable; pass NUMBER');
}
check(/^\d{4}( \d{4}){4}$/.test(number), 'number is 20 digits in groups of four');

const bad = await call('POST', '/v1/auth/enter', { number: number.slice(0, -1) + ((Number(number.at(-1)) + 1) % 10) });
check(bad.status === 400, 'typo rejected by check digit (not counted as a guess)');

const phone1 = await call('POST', '/v1/auth/enter', { number });
const t1: string = phone1.json.token;
check(phone1.json.needsName === !!boot.json?.number, 'first entry asks for name');
await call('POST', '/v1/me/name', { preferredName: 'Nisar' }, t1);

const profile = {
  expectedRevision: 0,
  profile: {
    ageYears: 30, goals: ['muscle_gain', 'strength'], primaryGoal: 'muscle_gain', focusAreas: [], startingPoint: 'muscular',
    experience: 'experienced', yearsTrained: 7, weekdays: [0, 1, 2, 3, 4, 5, 6], sessionMinutes: 60, defaultSetting: 'gym',
    timeZone: 'Asia/Karachi', units: 'metric', baselineActivity: 'on_feet_some', heightCm: null, weightKg: null, equationSex: null,
  },
  equipment: [
    { setting: 'gym', items: ['barbell', 'squat_rack', 'leg_press', 'hack_squat', 'dumbbell', 'flat_bench', 'chest_press_machine', 'lat_pulldown', 'hip_thrust_machine', 'back_extension_bench'], bandLevels: { mini: [], long: [] } },
    { setting: 'home', items: ['bodyweight', 'floor_mat', 'mini_loop_band'], bandLevels: { mini: ['light', 'medium', 'heavy'], long: [] } },
  ],
  restrictions: [],
};
const put = await call('PUT', '/v1/me/profile', profile, t1);
check(put.status === 200, 'onboarding saved');

let today = (await call('GET', '/v1/me/today?tz=Asia/Karachi', undefined, t1)).json;
check(/^(Good (morning|afternoon|evening)|Hello), Nisar$/.test(today.greeting ?? '') || today.preferredName === 'Nisar', `greeting/name present (${today.greeting ?? today.preferredName})`);
check(today.state === 'workout', `today is a workout (${today.state})`);
check((today.workout?.items?.length ?? 0) >= 2, `workout has ${today.workout?.items?.length} items`);
const date = today.localDate;

const start = await call('POST', `/v1/me/days/${date}/start`, {}, t1);
check(start.json?.workoutId, 'workout started');
const again = await call('POST', `/v1/me/days/${date}/start`, {}, t1);
check(again.json?.workoutId === start.json?.workoutId, 'start is idempotent');

const item = today.workout.items[0];
for (let i = 0; i < 2; i++) {
  const setId = `set_${date}_${i}_${Math.random().toString(36).slice(2, 10)}`;
  const body = { id: setId, itemKey: item.key, exerciseId: item.exerciseId, setIndex: i, reps: 8, loadKg: 60, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: new Date().toISOString() };
  const r = await call('POST', `/v1/me/workouts/${start.json.workoutId}/sets`, body, t1);
  const dup = await call('POST', `/v1/me/workouts/${start.json.workoutId}/sets`, body, t1);
  check(r.status === 200 && dup.status === 200, `set ${i + 1} logged (retry safe)`);
}
today = (await call('GET', '/v1/me/today', undefined, t1)).json;
check(today.state === 'active' && today.workout.sets.length === 2, `today shows active workout with 2 sets (${today.state}, ${today.workout?.sets?.length})`);

const fin = await call('POST', `/v1/me/workouts/${start.json.workoutId}/finish`, { status: 'completed', effort: 'about_right' }, t1);
check(fin.json?.status === 'completed', 'workout finished');
today = (await call('GET', '/v1/me/today', undefined, t1)).json;
check(today.state === 'done', `today shows done (${today.state})`);

// Second phone: same number, no name prompt, no onboarding, same history.
const phone2 = await call('POST', '/v1/auth/enter', { number: number.replace(/ /g, '') }, undefined);
check(phone2.json.needsName === false && phone2.json.needsOnboarding === false, 'second phone skips name and onboarding');
const t2: string = phone2.json.token;
const hist = (await call('GET', '/v1/me/history', undefined, t2)).json;
check(hist.items?.[0]?.status === 'completed' && hist.items[0].setCount === 2, 'second phone sees the logged workout');
const today2 = (await call('GET', '/v1/me/today', undefined, t2)).json;
check(today2.state === 'done' && today2.program?.id === today.program?.id, 'second phone sees same plan and today state');

const unauth = await call('GET', '/v1/me/today');
check(unauth.status === 401, 'no token → 401');

console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
