// Browser acceptance test: Today → Start → Log → Finish, second-phone restore,
// greeting by local time. BASE and NUMBER env vars; SHOTS=dir to save screenshots.
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE ?? 'http://localhost:8787';
const NUMBER = process.env.NUMBER;
const SHOTS = process.env.SHOTS;
let failures = 0;
const check = (c, l) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${l}`); if (!c) failures++; };
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

const browser = await chromium.launch();
const phone = { ...devices['Pixel 7'], timezoneId: 'Asia/Karachi' };

// Phone 1, 9 am Karachi time
const ctx1 = await browser.newContext(phone);
await ctx1.clock.install({ time: new Date('2026-12-21T04:10:00Z') }); // 09:10 PKT, a Monday
const p = await ctx1.newPage();
p.on('pageerror', (e) => { console.log('PAGE ERROR', e.message); failures++; });
await p.goto(BASE);
await p.getByLabel('Your number').fill(NUMBER);
await shot(p, '01-enter');
await p.getByRole('button', { name: 'Continue' }).click();
await p.getByPlaceholder('Your name').fill('Nisar');
await p.getByRole('button', { name: 'Continue' }).click();
// Onboarding
await p.getByRole('heading', { name: 'About you' }).waitFor();
await p.getByLabel('Age').fill('34');
await p.getByRole('radio', { name: '3+ years' }).click();
await p.getByRole('button', { name: 'Next' }).click();
await p.getByRole('button', { name: 'Build muscle' }).click();
await p.getByRole('button', { name: 'Next' }).click();
for (const d of ['Tue', 'Thu', 'Sat']) await p.getByRole('button', { name: d, exact: true }).click(); // add to default Mon/Wed/Fri
await p.getByRole('radio', { name: '60 min' }).click();
await p.getByRole('button', { name: 'Next' }).click();
await p.getByLabel('I train at home').check();
await shot(p, '02-where');
await p.getByRole('button', { name: 'Next' }).click();
await p.getByRole('button', { name: 'Next' }).click();
await p.getByLabel(/Avoid heavy straining/).check();
await shot(p, '03-health');
await p.getByRole('button', { name: 'Build my plan' }).click();

await p.getByText('Good morning, Nisar').waitFor({ timeout: 15000 });
check(true, 'greeting "Good morning, Nisar" at 09:10 local');
await shot(p, '04-today');
const startBtn = p.getByRole('button', { name: 'Start workout' });
check(await startBtn.isVisible(), 'Start workout is the main action');
const todayText = await p.locator('#root').innerText();
check(!/Barbell Back Squat|Barbell Deadlift/i.test(todayText), 'straining restriction keeps back squat/deadlift out');

// Switch to home and back to show adaptation
await p.getByRole('button', { name: /Change today/ }).click();
await p.getByRole('radio', { name: 'Home' }).click();
const homeOk = await p.getByText(/^Home · about/).waitFor({ timeout: 15000 }).then(() => true, () => false);
await shot(p, '05-home-switch');
check(homeOk, 'switched today to home');
await p.getByRole('radio', { name: 'Gym' }).click();
await p.getByText(/^Gym · about/).waitFor({ timeout: 15000 });
await p.getByRole('button', { name: 'Done' }).click();

await startBtn.click();
await p.getByRole('button', { name: 'Log set' }).waitFor();
await shot(p, '06-player');
await p.getByLabel('More reps').click();
await p.getByRole('button', { name: 'Log set' }).click();
check(await p.getByRole('timer').isVisible(), 'quiet rest timer starts after a set');
await shot(p, '07-logged');
await p.getByRole('button', { name: 'Skip' }).click();
await p.getByRole('button', { name: 'Log set' }).click();
await p.getByRole('button', { name: 'Skip' }).click();

// Swap the second exercise
await p.getByRole('button', { name: 'Next exercise' }).click();
const before = await p.locator('h1').innerText();
await p.getByRole('button', { name: 'Swap exercise' }).click();
await p.locator('.sheet button.full, .sheet p.muted').first().waitFor();
await p.waitForFunction(() => !document.body.innerText.includes('Finding options'), null, { timeout: 15000 });
await shot(p, '08-swap');
const opt = p.locator('.sheet button.full').first();
if (await opt.isVisible()) {
  await opt.click();
  await p.waitForFunction((b) => document.querySelector('h1')?.textContent !== b, before, { timeout: 15000 }).catch(() => undefined);
  check((await p.locator('h1').innerText()) !== before, `swapped ${before} → ${await p.locator('h1').innerText()}`);
} else check(false, 'swap options shown');
await p.getByRole('button', { name: 'Log set' }).click();

await p.getByRole('button', { name: 'Finish', exact: true }).click();
await p.getByRole('radio', { name: 'About right' }).click();
await shot(p, '09-finish');
await p.getByRole('button', { name: 'Save workout' }).click();
await p.getByText('Done for today').waitFor();
check(true, 'finished: Today shows done');
await shot(p, '10-done');

// Phone 2, evening
const ctx2 = await browser.newContext(phone);
await ctx2.clock.install({ time: new Date('2026-12-21T14:30:00Z') }); // 19:30 PKT
const q = await ctx2.newPage();
await q.goto(BASE);
await q.getByLabel('Your number').fill(NUMBER.replace(/ /g, ''));
await q.getByRole('button', { name: 'Continue' }).click();
await q.getByText('Good evening, Nisar').waitFor({ timeout: 15000 });
check(true, 'second phone: no name/onboarding, greeting "Good evening, Nisar" at 19:30');
check(await q.getByText('Done for today').isVisible(), 'second phone sees today done');
await q.getByRole('button', { name: 'History' }).click();
await q.getByText('sets', { exact: false }).first().waitFor();
const hist = await q.locator('#root').innerText();
check(/[0-9]+ sets/.test(hist), 'second phone sees logged history');
await shot(q, '11-phone2-history');

// Reopen phone 1 in the afternoon: stays signed in, greeting changes
await ctx1.clock.setFixedTime(new Date('2026-12-21T09:00:00Z')); // 14:00 PKT
await p.reload();
await p.getByText('Good afternoon, Nisar').waitFor({ timeout: 15000 });
check(true, 'same phone reopens signed in with "Good afternoon, Nisar" at 14:00');

await browser.close();
console.log(failures ? `\n${failures} FAILED` : '\nALL PASSED');
process.exit(failures ? 1 : 0);
