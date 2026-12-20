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
// Onboarding: one decision per screen, taps only (typing for age).
const next = () => p.getByRole('button', { name: 'Next', exact: true }).click();
await p.getByRole('heading', { name: 'What’s your main goal?' }).waitFor();
await p.getByRole('button', { name: /Build muscle/ }).click(); await next();
await p.getByRole('button', { name: /3\+ years/ }).click(); await next();
await p.getByRole('button', { name: /Balanced/ }).click(); await next();
for (const d of ['Tue', 'Thu', 'Sat']) await p.getByRole('button', { name: d, exact: true }).click(); // add to default Mon/Wed/Fri
await next();
await p.getByRole('button', { name: /60 min/ }).click(); await next();
await p.getByRole('button', { name: /^Both$/ }).click();
await shot(p, '02-where');
await next();
await p.getByRole('button', { name: /Standard gym/ }).click(); await next();
await p.getByRole('button', { name: /Mini loop bands/ }).click(); await next();
await p.getByRole('button', { name: /Avoid heavy straining/ }).click();
await shot(p, '03-health');
await next();
await p.getByLabel('Age').fill('34'); await next();
await p.getByRole('heading', { name: 'Your setup' }).waitFor();
check(/Avoid heavy straining/.test(await p.locator('.sum-grid').innerText()), 'summary shows the choices before the plan is built');
await p.getByRole('button', { name: 'Build my plan' }).click();

await p.getByText('Good morning, Nisar').waitFor({ timeout: 15000 });
check(true, 'greeting "Good morning, Nisar" at 09:10 local');
await shot(p, '04-today');
// The server dates the plan by real time in the phone's zone; on a rest day use the real "Train anyway" path.
if (await p.getByText('Rest day').isVisible()) {
  await p.getByRole('button', { name: /Feeling good\? Train anyway/ }).click();
  await p.getByRole('button', { name: 'Start workout' }).waitFor({ timeout: 15000 });
  check(true, 'rest day: "Train anyway" brings up a workout');
}
const startBtn = p.getByRole('button', { name: 'Start workout' });
check(await startBtn.isVisible(), 'Start workout is the main action');
const todayText = await p.locator('#root').innerText();
check(!/Barbell Back Squat|Barbell Deadlift/i.test(todayText), 'straining restriction keeps back squat/deadlift out');

// Switch to home and back through the Place picker.
await p.getByRole('button', { name: /Training at gym\. Change place/ }).click();
await p.locator('.place-opt').filter({ hasText: 'Home' }).click();
// Accounts without a home setup are asked for their equipment first.
const save = p.getByRole('button', { name: 'Save and train at home' });
if (await save.waitFor({ timeout: 1500 }).then(() => true, () => false)) await save.click();
const homeOk = await p.getByRole('button', { name: /Training at home\. Change place/ }).waitFor({ timeout: 15000 }).then(() => true, () => false);
await shot(p, '05-home-switch');
check(homeOk, 'picker switched today to home');
await p.getByRole('button', { name: /Training at home\. Change place/ }).click();
await p.locator('.place-opt').filter({ hasText: 'Gym' }).click();
await p.getByRole('button', { name: /Training at gym\. Change place/ }).waitFor({ timeout: 15000 });
await p.getByRole('button', { name: 'View workout' }).click();
check(await p.locator('.sheet .preview li, .sheet li').count() > 2, 'View workout lists the exercises');
await p.locator('.sheet').getByRole('button', { name: 'Close' }).first().click();

await startBtn.click();
const logBtn = p.getByRole('button', { name: /^Log (extra )?set/ });
await logBtn.waitFor();
await shot(p, '06-player');
check(await p.getByRole('button', { name: /Swap/ }).isVisible(), 'Swap sits beside the exercise');
await p.getByLabel('More reps').click();
await logBtn.click();
check(await p.getByRole('timer').count() === 0, 'rest countdown waits for the user');
await p.getByRole('button', { name: /rest timer/ }).click();
check(await p.getByRole('timer').isVisible(), 'tapping Rest starts the visual countdown');
await shot(p, '07-rest');
await p.getByRole('button', { name: /^Start set/ }).click();
await logBtn.click();

// Swap the second exercise
await p.getByRole('button', { name: 'Skip to next' }).click();
const before = await p.locator('h1').innerText();
await p.getByRole('button', { name: /Swap/ }).click();
await p.getByRole('button', { name: /Unavailable today/ }).click();
check(await p.getByRole('button', { name: /I’d rather not/ }).count() === 0, 'choosing a reason hides the others');
await p.locator('.sheet .swap-opt, .sheet p.muted').first().waitFor();
await p.waitForFunction(() => !document.body.innerText.includes('Finding options'), null, { timeout: 15000 });
await shot(p, '08-swap');
const opt = p.locator('.sheet .swap-opt').first();
if (await opt.isVisible()) {
  await opt.click();
  await p.waitForFunction((b) => document.querySelector('h1')?.textContent !== b, before, { timeout: 15000 }).catch(() => undefined);
  check((await p.locator('h1').innerText()) !== before, `swapped ${before} → ${await p.locator('h1').innerText()}`);
} else check(false, 'swap options shown');
await logBtn.click();

await p.getByRole('button', { name: 'Finish', exact: true }).first().click();
await p.getByRole('radio', { name: 'About right' }).click();
await shot(p, '09-finish');
await p.getByRole('button', { name: 'Save workout' }).click();
await p.getByText('Workout complete').waitFor();
check(true, 'finished: Today shows the workout complete recap');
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
check(await q.getByText('Workout complete').isVisible(), 'second phone sees today done');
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
