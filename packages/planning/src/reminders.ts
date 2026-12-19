/**
 * REM-01 / REM-02 scheduling. Pure functions; the Worker cron uses them to
 * decide when a reminder is due and which wording applies.
 */
import { addDays, daysBetween, isoWeekday, localDateInZone } from './dates.js';

/** Minutes east of UTC for a zone at an instant. */
function offsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60_000);
}

/** The UTC instant of a local wall-clock time. A time skipped by a DST jump moves forward by the gap. */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [hh, mm] = time.split(':').map(Number) as [number, number];
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let t = wall - offsetMinutes(new Date(wall), timeZone) * 60_000;
  t = wall - offsetMinutes(new Date(t), timeZone) * 60_000;
  return new Date(t);
}

/** Next instant strictly after `now` when it is `time` locally. */
export function nextDueUtc(time: string, timeZone: string, now: Date): Date {
  const today = localDateInZone(now, timeZone);
  for (let i = 0; i < 3; i++) {
    const at = zonedTimeToUtc(addDays(today, i), time, timeZone);
    if (at.getTime() > now.getTime()) return at;
  }
  return zonedTimeToUtc(addDays(today, 3), time, timeZone);
}

/**
 * Scheduled training days before `today` with no counted workout since the last
 * one, counting back from yesterday (never before the program start, at most 14).
 * Any counted workout, scheduled or not, ends the count.
 */
export function missedScheduledDays(weekdays: number[], today: string, countedDates: ReadonlySet<string>, startDate: string): number {
  let missed = 0;
  for (let d = addDays(today, -1); daysBetween(startDate, d) >= 0 && daysBetween(d, today) <= 14; d = addDays(d, -1)) {
    if (countedDates.has(d)) break;
    if (weekdays.includes(isoWeekday(d))) missed++;
  }
  return missed;
}

export type ReminderKind = 'daily' | 'missed';

/**
 * Which reminder (if any) to send for a training day.
 * The missed-session follow-up goes once, when the count first reaches the threshold.
 */
export function reminderKind(opts: { todayIsTraining: boolean; daily: boolean; missedPrompt: boolean; missed: number; threshold?: number }): ReminderKind | null {
  if (!opts.todayIsTraining) return null;
  const threshold = opts.threshold ?? 2;
  if (opts.missedPrompt && opts.missed === threshold) return 'missed';
  return opts.daily ? 'daily' : null;
}

/** Lock-screen safe text: no goals, health, body or calorie details. */
export const REMINDER_TEXT: Record<ReminderKind | 'test', { title: string; body: string }> = {
  daily: { title: 'RepRhythm', body: 'Today’s workout is ready when you are.' },
  missed: { title: 'RepRhythm', body: 'Your plan is updated and ready when you are.' },
  test: { title: 'RepRhythm', body: 'Reminders are on. This is how they’ll look.' },
};
