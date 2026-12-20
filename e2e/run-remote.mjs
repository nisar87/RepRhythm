// Runs the browser and API acceptance tests against a deployed Worker (staging or pilot).
//   BASE=https://… OWNER=<owner number> node e2e/run-remote.mjs
// Every test person is a new "E2E fix test" account, deleted at the end; the owner only invites them
// and reads feedback. The feedback test opens the owner's Settings, so it runs only once the owner is
// onboarded (set FEEDBACK=1). Numbers are never printed.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), worker = join(root, 'apps/worker');
const BASE = process.env.BASE;
const call = async (method, path, body, token) => {
  const r = await fetch(`${BASE}/v1${path}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await r.json().catch(() => null);
  if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(json?.error?.code ?? '')}`);
  return json;
};
const ownerToken = (await call('POST', '/auth/enter', { number: process.env.OWNER })).token;
const made = [];
const person = async (label, name, onboard = true) => {
  const number = (await call('POST', '/admin/accounts', { label: 'E2E fix test ' + label }, ownerToken)).number;
  made.push(number);
  if (!name) return number;
  const token = (await call('POST', '/auth/enter', { number })).token;
  await call('POST', '/me/name', { preferredName: name }, token);
  if (onboard) await call('PUT', '/me/profile', { expectedRevision: 0, profile: {
    ageYears: 30, goals: ['muscle_gain'], primaryGoal: 'muscle_gain', focusAreas: [], startingPoint: 'unsure', experience: 'intermediate', yearsTrained: 3,
    weekdays: [0, 1, 2, 3, 4, 5, 6], sessionMinutes: 60, defaultSetting: 'gym', timeZone: 'Asia/Karachi', units: 'metric', baselineActivity: 'on_feet_some', heightCm: null, weightKg: null, equationSex: null },
    equipment: [{ setting: 'gym', items: ['barbell', 'squat_rack', 'dumbbell', 'flat_bench', 'cable_station', 'lat_pulldown', 'leg_press', 'leg_extension', 'lying_leg_curl'], bandLevels: { mini: [], long: [] } }],
    restrictions: [] }, token);
  return number;
};
const tsx = worker + '/node_modules/.bin/tsx';
const tests = [
  ['smoke', tsx, ['scripts/smoke.ts'], async () => ({ NUMBER: await person('Smoke', 'Nisar', false) }), worker],
  ['isolation', tsx, ['scripts/isolation.ts'], async () => ({ OWNER: process.env.OWNER }), worker],
  ['flow', 'node', ['e2e/flow.mjs'], async () => ({ NUMBER: await person('Flow') }), root],
  ['nutrition', 'node', ['e2e/nutrition.mjs'], async () => ({ N: await person('Nutrition', 'Nadia') }), root],
  ...(process.env.FEEDBACK ? [['feedback', 'node', ['e2e/feedback.mjs'], async () => ({ N: await person('Feedback', 'Farah'), OWNER: process.env.OWNER }), root]] : []),
  ['reminders-ui', 'node', ['e2e/reminders-ui.mjs'], async () => ({ N: await person('Reminders', 'Rafi') }), root],
  ['offline', 'node', ['e2e/offline.mjs'], async () => ({ N: await person('Offline', 'Omar') }), root],
];
const results = [];
for (const [name, cmd, args, envFor, cwd] of tests) {
  console.log(`\n=== ${name} ===`);
  const env = { ...process.env, ...(await envFor()) };
  
  const r = await new Promise((res) => spawn(cmd, args, { cwd, env, stdio: 'inherit' }).on('exit', (c, s) => res(c ?? s)));
  results.push([name, r]);
}
let cleaned = 0;
for (const number of made) {
  try { const t = (await call('POST', '/auth/enter', { number })).token; await call('DELETE', '/me/account', { confirm: 'DELETE', number }, t); cleaned++; } catch (e) { console.log('cleanup failed:', e.message); }
}
await call('POST', '/me/sign-out', {}, ownerToken).catch(() => {});
console.log('\n=== summary ===');
for (const [n, r] of results) console.log(`${r === 0 ? 'PASS' : 'FAIL'}  ${n}`);
console.log(`cleanup ${cleaned}/${made.length}`);
process.exit(results.every(([, r]) => r === 0) ? 0 : 1);
