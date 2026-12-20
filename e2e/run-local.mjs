// Runs the browser and API acceptance tests against a local Worker (wrangler dev + local D1).
//   pnpm e2e                 build the web app, start a fresh local stack, run every test
//   SKIP_BUILD=1 pnpm e2e    reuse apps/web/dist
//   ONLY=flow,offline        run just these tests
//   KEEP=1                   keep the local database directory afterwards (path is printed)
//   SHOTS=dir                screenshots from the browser tests
// Needs no Claude key and no push service: plans stay starter templates and reminders can't send.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const worker = join(root, 'apps/worker');
const wrangler = join(worker, 'node_modules/.bin/wrangler');
const PORT = Number(process.env.PORT ?? 8787);
const BASE = `http://localhost:${PORT}`;
// No telemetry and no request.cf download: the tests never talk to Cloudflare.
process.env.WRANGLER_SEND_METRICS ??= 'false';
process.env.CLOUDFLARE_CF_FETCH_ENABLED ??= 'false';
const work = mkdtempSync(join(tmpdir(), 'reprhythm-e2e-'));
const persist = join(work, 'state');

function run(cmd, args, opts = {}) {
  console.log(`\n$ ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} exited ${r.status ?? r.signal}`);
}

let dev;
let log = '';
async function main() {
  if (!process.env.SKIP_BUILD) run('pnpm', ['--filter', '@reprhythm/web', 'build'], { cwd: root });
  run('pnpm', ['exec', 'tsx', 'scripts/embed-assets.ts'], { cwd: worker });

  run(wrangler, ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', persist], { cwd: worker, env: { ...process.env, CI: '1' } });
  const release = readdirSync(join(root, 'content/releases'))
    .filter((f) => /^catalog-r\d+\.json$/.test(f))
    .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))
    .at(-1);
  console.log(`\nseeding ${release}`);
  const sql = spawnSync('pnpm', ['exec', 'tsx', 'src/release.ts', 'sql', join(root, 'content/releases', release)], { cwd: join(root, 'tools/catalog'), encoding: 'utf8', maxBuffer: 1 << 28 });
  if (sql.status !== 0) throw new Error(`release sql failed: ${sql.stderr}`);
  writeFileSync(join(work, 'catalog.sql'), sql.stdout);
  run(wrangler, ['d1', 'execute', 'DB', '--local', '--persist-to', persist, '--file', join(work, 'catalog.sql')], { cwd: worker });

  const bootstrapCode = randomBytes(24).toString('hex');
  writeFileSync(join(work, '.dev.vars'), `ACCOUNT_PEPPER=${randomBytes(20).toString('hex')}\nBOOTSTRAP_CODE=${bootstrapCode}\n`);
  console.log(`\n$ wrangler dev --port ${PORT} (log: ${join(work, 'wrangler.log')})`);
  dev = spawn(wrangler, ['dev', '--local', '--port', String(PORT), '--persist-to', persist, '--env-file', join(work, '.dev.vars'), '--show-interactive-dev-session=false'], {
    cwd: worker, stdio: ['ignore', 'pipe', 'pipe'], detached: true,
  });
  dev.stdout.on('data', (d) => { log += d; });
  dev.stderr.on('data', (d) => { log += d; });
  const exited = new Promise((res) => dev.on('exit', (code) => res(code)));
  for (let i = 0; ; i++) {
    if (await Promise.race([exited.then(() => true), new Promise((r) => setTimeout(() => r(false), 500))])) throw new Error(`wrangler dev exited early:\n${log}`);
    if (await fetch(`${BASE}/v1/health`).then((r) => r.status < 500, () => false)) break;
    if (i > 120) throw new Error(`wrangler dev did not answer on ${BASE} in 60 s:\n${log}`);
  }
  console.log('worker is up');

  const call = async (method, path, body, token) => {
    const r = await fetch(`${BASE}/v1${path}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const json = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${JSON.stringify(json)}`);
    return json;
  };
  const owner = (await call('POST', '/admin/bootstrap', { code: bootstrapCode, label: 'Owner' })).number;
  const ownerToken = (await call('POST', '/auth/enter', { number: owner })).token;
  /** A new account; with a name it is also onboarded (trains every day at the gym, so today is a workout). */
  const person = async (label, name) => {
    const number = label === 'Owner' ? owner : (await call('POST', '/admin/accounts', { label }, ownerToken)).number;
    if (!name) return number;
    const token = label === 'Owner' ? ownerToken : (await call('POST', '/auth/enter', { number })).token;
    await call('POST', '/me/name', { preferredName: name }, token);
    await call('PUT', '/me/profile', { expectedRevision: 0, profile: {
      ageYears: 30, goals: ['muscle_gain'], primaryGoal: 'muscle_gain', focusAreas: [], startingPoint: 'unsure', experience: 'intermediate', yearsTrained: 3,
      weekdays: [0, 1, 2, 3, 4, 5, 6], sessionMinutes: 60, defaultSetting: 'gym', timeZone: 'Asia/Karachi', units: 'metric', baselineActivity: 'on_feet_some', heightCm: null, weightKg: null, equationSex: null },
      equipment: [{ setting: 'gym', items: ['barbell', 'squat_rack', 'dumbbell', 'flat_bench', 'cable_station', 'lat_pulldown', 'leg_press', 'leg_extension', 'lying_leg_curl'], bandLevels: { mini: [], long: [] } }],
      restrictions: [] }, token);
    return number;
  };
  const named = async (label, name) => {
    // smoke.ts onboards the account itself; it only expects the name to be set already.
    const number = await person(label);
    const { token } = await call('POST', '/auth/enter', { number });
    await call('POST', '/me/name', { preferredName: name }, token);
    return number;
  };
  await person('Owner', 'Owner');

  const tsx = join(worker, 'node_modules/.bin/tsx');
  const tests = [
    ['smoke', tsx, ['scripts/smoke.ts'], async () => ({ NUMBER: await named('Smoke', 'Nisar') }), worker],
    ['isolation', tsx, ['scripts/isolation.ts'], async () => ({ OWNER: owner }), worker],
    ['flow', 'node', ['e2e/flow.mjs'], async () => ({ NUMBER: await person('Flow') }), root],
    ['nutrition', 'node', ['e2e/nutrition.mjs'], async () => ({ N: await person('Nutrition', 'Nadia') }), root],
    ['feedback', 'node', ['e2e/feedback.mjs'], async () => ({ N: await person('Feedback', 'Farah'), OWNER: owner }), root],
    ['reminders-ui', 'node', ['e2e/reminders-ui.mjs'], async () => ({ N: await person('Reminders', 'Rafi') }), root],
    ['offline', 'node', ['e2e/offline.mjs'], async () => ({ N: await person('Offline', 'Omar') }), root],
  ];
  const only = process.env.ONLY?.split(',');
  const results = [];
  for (const [name, cmd, args, envFor, cwd] of tests) {
    if (only && !only.includes(name)) continue;
    console.log(`\n=== ${name} ===`);
    const env = { ...process.env, BASE, ...(await envFor()) };
    const r = await new Promise((res) => spawn(cmd, args, { cwd, env, stdio: 'inherit' }).on('exit', (code, sig) => res(code ?? sig)));
    results.push([name, r]);
  }
  console.log('\n=== summary ===');
  for (const [name, r] of results) console.log(`${r === 0 ? 'PASS' : 'FAIL'}  ${name}${r === 0 ? '' : ` (exit ${r})`}`);
  return results.every(([, r]) => r === 0) && results.length > 0;
}

let ok = false;
try {
  ok = await main();
} catch (e) {
  console.error(`\n${e.message}`);
} finally {
  if (dev?.pid) try { process.kill(-dev.pid, 'SIGTERM'); } catch { /* already gone */ }
  writeFileSync(join(work, 'wrangler.log'), log);
  if (process.env.KEEP) console.log(`kept ${work}`);
  else if (ok) rmSync(work, { recursive: true, force: true });
  else console.log(`wrangler log and database kept in ${work}`);
}
process.exit(ok ? 0 : 1);
