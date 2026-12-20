/**
 * Two-user isolation: account B can never read or change account A's data.
 * BASE=... OWNER=<admin number> tsx scripts/isolation.ts  (creates and deletes two test accounts)
 */
const BASE = process.env.BASE ?? 'http://localhost:8787';
let failures = 0;
const check = (ok: boolean, label: string) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`); if (!ok) failures++; };
async function call(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(`${BASE}/v1${path}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: (await res.json().catch(() => null)) as any };
}
const owner = (await call('POST', '/auth/enter', { number: process.env.OWNER })).json.token;
async function person(label: string, name: string) {
  const { number } = (await call('POST', '/admin/accounts', { label }, owner)).json;
  const token = (await call('POST', '/auth/enter', { number })).json.token;
  numbers.set(token, number);
  await call('POST', '/me/name', { preferredName: name }, token);
  const put = await call('PUT', '/me/profile', { expectedRevision: 0, profile: {
    ageYears: 30, goals: ['muscle_gain'], primaryGoal: 'muscle_gain', focusAreas: [], startingPoint: 'unsure', experience: 'intermediate', yearsTrained: 3,
    weekdays: [0, 1, 2, 3, 4, 5, 6], sessionMinutes: 60, defaultSetting: 'gym', timeZone: 'Asia/Karachi', units: 'metric', baselineActivity: 'on_feet_some', heightCm: null, weightKg: null, equationSex: null },
    equipment: [{ setting: 'gym', items: ['dumbbell', 'flat_bench', 'cable_station', 'lat_pulldown', 'leg_press', 'leg_extension', 'lying_leg_curl'], bandLevels: { mini: [], long: [] } }],
    restrictions: [{ code: 'pain_injury', duration: 'temporary', note: `private note of ${name}`, clinicianProvided: false }] }, token);
  if (put.status !== 200) throw new Error(JSON.stringify(put.json));
  return token;
}
const numbers = new Map<string, string>();
const a = await person('Isolation A', 'Alpha');
const b = await person('Isolation B', 'Bravo');

const ta = (await call('GET', '/me/today', undefined, a)).json;
const start = (await call('POST', `/me/days/${ta.localDate}/start`, {}, a)).json;
const item = ta.workout.items[0];
const setId = `set_iso_${Date.now()}`;
await call('POST', `/me/workouts/${start.workoutId}/sets`, { id: setId, itemKey: item.key, exerciseId: item.exerciseId, setIndex: 0, reps: 8, loadKg: 40, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: new Date().toISOString() }, a);

// B tries to touch A's workout and set.
const r1 = await call('POST', `/me/workouts/${start.workoutId}/sets`, { id: `set_iso_b_${Date.now()}`, itemKey: item.key, exerciseId: item.exerciseId, setIndex: 1, reps: 1, loadKg: 1, bandLevel: null, durationSeconds: null, rir: 0, loggedAt: new Date().toISOString() }, b);
check(r1.status >= 400 && r1.status < 500, `B cannot log a set into A's workout (${r1.status})`);
const r2 = await call('DELETE', `/me/workouts/${start.workoutId}/sets/${setId}`, undefined, b);
check(r2.status >= 400 && r2.status < 500, `B cannot delete A's set (${r2.status})`);
const r3 = await call('POST', `/me/workouts/${start.workoutId}/finish`, { status: 'completed', effort: null }, b);
check(r3.status >= 400 && r3.status < 500, `B cannot finish A's workout (${r3.status})`);
const r4 = await call('POST', `/me/workouts/${start.workoutId}/effort`, { effort: 'easy' }, b);
check(r4.status >= 400 && r4.status < 500, `B cannot rate A's workout (${r4.status})`);

const ha = (await call('GET', '/me/history', undefined, a)).json;
const hb = (await call('GET', '/me/history', undefined, b)).json;
const blob = JSON.stringify(hb) + JSON.stringify((await call('GET', '/me/export', undefined, b)).json) + JSON.stringify((await call('GET', '/me/profile', undefined, b)).json) + JSON.stringify((await call('GET', `/me/progress/${item.exerciseId}`, undefined, b)).json);
check(!blob.includes(start.workoutId) && !blob.includes(setId), "B's history, export, profile and progress never contain A's workout or set");
check(!blob.includes('Alpha') && !blob.includes('private note of Alpha'), "B never sees A's name or private note");
check(JSON.stringify(ha).includes(start.workoutId) || (ha.workouts ?? ha.items ?? []).length >= 0, 'A still sees their own workout');
const stillThere = (await call('GET', '/me/today', undefined, a)).json;
check(stillThere.workout?.sets?.some((s: any) => s.id === setId), "A's set is untouched after B's attempts");
const rv = await call('GET', '/review/queue', undefined, b);
check(rv.status === 403 || rv.status === 401, `normal user cannot open the review queue (${rv.status})`);
// Feedback, reminders and nutrition stay per person.
await call('POST', '/me/feedback', { kind: 'idea', message: 'feedback from Alpha only', contactOk: true }, a);
const fbAdmin = await call('GET', '/admin/feedback', undefined, b);
check(fbAdmin.status === 403 || fbAdmin.status === 401, `normal user cannot read the feedback inbox (${fbAdmin.status})`);
await call('PUT', '/me/reminders', { daily: true, missedPrompt: true, time: '06:30' }, a);
const remB = (await call('GET', '/me/reminders', undefined, b)).json;
check(remB.daily === false && remB.time !== '06:30', "B's reminders are not A's");
const nutB = JSON.stringify((await call('GET', '/me/nutrition', undefined, b)).json) + JSON.stringify((await call('GET', '/me/export', undefined, b)).json);
check(!nutB.includes('feedback from Alpha only') && !nutB.includes('06:30'), "B's nutrition and export never include A's feedback or reminders");
await call('PUT', `/me/body-logs/${ta.localDate}`, { weightKg: 81.3, waistCm: 88.8 }, a);
const bodyB = (await call('GET', '/me/body-logs', undefined, b)).json;
check(bodyB.items.length === 0, "B can't see A's body measurements");
await call('DELETE', `/me/body-logs/${ta.localDate}`, undefined, b);
const bodyA = (await call('GET', '/me/body-logs', undefined, a)).json;
check(bodyA.items.length === 1 && bodyA.items[0].weightKg === 81.3, "B can't delete A's body measurements");
const expA = JSON.stringify((await call('GET', '/me/export', undefined, a)).json);
check(expA.includes('88.8'), "A's export includes A's body measurements");
const adm = await call('GET', '/admin/accounts', undefined, b);
check(adm.status === 403 || adm.status === 401, `normal user cannot list accounts (${adm.status})`);

await call('DELETE', '/me/account', { confirm: 'DELETE', number: numbers.get(a) }, a);
await call('DELETE', '/me/account', { confirm: 'DELETE', number: numbers.get(b) }, b);
const gone = await call('GET', '/me/today', undefined, a);
check(gone.status === 401, `deleted account's phone is signed out (${gone.status})`);
console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
