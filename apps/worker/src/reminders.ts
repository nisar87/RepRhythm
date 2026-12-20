/**
 * REM-01/02 dispatch. The cron finds due reminders, claims each slot once,
 * re-checks today's state and settings, and sends generic text only.
 * Never calls Claude; never logs endpoints, keys or payloads.
 */
import { REMINDER_TEXT, localDateInZone, missedScheduledDays, nextDueUtc, reminderKind, type ReminderKind } from '@reprhythm/planning';
import type { Env } from './env.js';
import { loadUserState } from './state.js';
import { deriveToday } from './service.js';
import { sendPush, type Vapid } from './push.js';
import { nowIso } from './util.js';

/** Reminders later than this are dropped rather than sent stale. */
const STALE_MS = 90 * 60_000;

export function vapidConfig(env: Env): Vapid | null {
  if (!env.VAPID_PRIVATE_JWK) return null;
  try {
    return { privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK) as JsonWebKey, subject: env.VAPID_SUBJECT ?? 'https://reprhythm.app' };
  } catch {
    return null;
  }
}

/** Sends to every device of an account; prunes subscriptions the push service says are gone. */
export async function pushToAccount(env: Env, accountId: string, kind: ReminderKind | 'test'): Promise<{ sent: number; devices: number }> {
  const v = vapidConfig(env);
  const subs = await env.DB.prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE account_id = ?').bind(accountId).all<{ id: string; endpoint: string; p256dh: string; auth: string }>();
  if (!v) return { sent: 0, devices: subs.results.length };
  let sent = 0;
  for (const s of subs.results) {
    let outcome: Awaited<ReturnType<typeof sendPush>> = 'failed';
    try {
      outcome = await sendPush(s, { ...REMINDER_TEXT[kind], url: '/' }, v, { allowLocal: env.ENVIRONMENT === 'test' });
    } catch {
      outcome = 'failed';
    }
    if (outcome === 'sent') {
      sent++;
      await env.DB.prepare('UPDATE push_subscriptions SET last_success_at = ?, fail_count = 0 WHERE id = ?').bind(nowIso(), s.id).run();
    } else if (outcome === 'gone') {
      await env.DB.prepare('DELETE FROM push_subscriptions WHERE id = ?').bind(s.id).run();
    } else {
      await env.DB.prepare('UPDATE push_subscriptions SET fail_count = fail_count + 1 WHERE id = ?').bind(s.id).run();
      await env.DB.prepare('DELETE FROM push_subscriptions WHERE id = ? AND fail_count >= 10').bind(s.id).run();
    }
  }
  return { sent, devices: subs.results.length };
}

interface DueRow { account_id: string; daily: number; missed_prompt: number; time: string; next_due_at: string }

export async function runReminders(env: Env, now = new Date()): Promise<{ checked: number; sent: number }> {
  const due = await env.DB.prepare('SELECT account_id, daily, missed_prompt, time, next_due_at FROM reminder_settings WHERE next_due_at IS NOT NULL AND next_due_at <= ? ORDER BY next_due_at LIMIT 200')
    .bind(now.toISOString()).all<DueRow>();
  let sent = 0;
  for (const r of due.results) {
    try {
      sent += await handleDue(env, r, now);
    } catch (e) {
      console.error(JSON.stringify({ job: 'reminders', error: (e as Error).name }));
    }
  }
  return { checked: due.results.length, sent };
}

/** Quiet period: nothing is sent between 22:00 and 05:00 local time. */
export const QUIET = { from: '22:00', until: '05:00' } as const;
export const inQuietPeriod = (time: string) => time > QUIET.from || time < QUIET.until;

async function handleDue(env: Env, r: DueRow, now: Date): Promise<number> {
  const state = await loadUserState(env, r.account_id);
  const tz = state.profile?.timeZone ?? 'UTC';
  // Claim by advancing the due time; a concurrent run sees no change and stops.
  const next = nextDueUtc(r.time, tz, now).toISOString();
  const claim = await env.DB.prepare('UPDATE reminder_settings SET next_due_at = ? WHERE account_id = ? AND next_due_at = ?').bind(next, r.account_id, r.next_due_at).run();
  if (!claim.meta.changes) return 0;
  const dueAt = new Date(r.next_due_at);
  if (now.getTime() - dueAt.getTime() > STALE_MS) return 0;
  if (!state.profile || !state.program) return 0;
  if (inQuietPeriod(r.time)) return 0;

  const localDate = localDateInZone(dueAt, tz);
  const slot = await env.DB.prepare("INSERT INTO reminder_dispatches (slot_key, account_id, status, created_at) VALUES (?, ?, 'claimed', ?) ON CONFLICT(slot_key) DO NOTHING")
    .bind(`${r.account_id}:${localDate}`, r.account_id, nowIso()).run();
  if (!slot.meta.changes) return 0;

  // Re-check right before sending: today's real state and the current settings.
  const fresh = await env.DB.prepare('SELECT daily, missed_prompt FROM reminder_settings WHERE account_id = ?').bind(r.account_id).first<{ daily: number; missed_prompt: number }>();
  const acc = await env.DB.prepare("SELECT preferred_name FROM accounts WHERE id = ? AND status = 'active'").bind(r.account_id).first<{ preferred_name: string | null }>();
  if (!fresh || !acc) return 0;
  const view = await deriveToday(env, state, acc.preferred_name ?? '_', false, tz);
  const counted = new Set(state.workouts.filter((w) => w.status === 'completed' || w.status === 'partial').map((w) => w.local_date));
  const kind = reminderKind({
    todayIsTraining: view.localDate === localDate && view.state === 'workout',
    daily: fresh.daily === 1,
    missedPrompt: fresh.missed_prompt === 1,
    missed: missedScheduledDays(state.profile.weekdays, localDate, counted, state.program.startDate),
  });
  if (!kind) {
    await env.DB.prepare("UPDATE reminder_dispatches SET status = 'not_needed' WHERE slot_key = ?").bind(`${r.account_id}:${localDate}`).run();
    return 0;
  }
  const res = await pushToAccount(env, r.account_id, kind);
  await env.DB.prepare('UPDATE reminder_dispatches SET kind = ?, status = ? WHERE slot_key = ?').bind(kind, res.sent ? 'sent' : 'no_device', `${r.account_id}:${localDate}`).run();
  return res.sent;
}
