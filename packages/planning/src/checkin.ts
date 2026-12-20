/**
 * "Repeated schedule mismatch" check-in (spec §7). Looks at the last three full
 * weeks; when the person trained fewer days than planned every week, or kept
 * training on other weekdays than planned, it suggests a schedule that matches
 * what they actually do. Only a suggestion: nothing changes until they confirm.
 */
import { addDays, daysBetween, isoWeekday } from './dates.js';

export interface ScheduleCheckIn {
  kind: 'fewer' | 'move';
  current: number[];
  suggested: number[];
  /** Training days done in each of the three weeks, oldest first. */
  done: number[];
}

const WEEKS = 3;

export function scheduleCheckIn(opts: { weekdays: number[]; startDate: string; today: string; counted: ReadonlySet<string> }): ScheduleCheckIn | null {
  const { weekdays, startDate, today, counted } = opts;
  const first = addDays(today, -7 * WEEKS);
  if (weekdays.length < 2 || daysBetween(startDate, first) < 0) return null;
  const planned = new Set(weekdays);
  const done: number[] = [];
  const byWeekday = new Array<number>(7).fill(0);
  for (let w = 0; w < WEEKS; w++) {
    let n = 0;
    for (let d = 0; d < 7; d++) {
      const date = addDays(first, w * 7 + d);
      if (!counted.has(date)) continue;
      n++;
      byWeekday[isoWeekday(date)]!++;
    }
    done.push(n);
  }
  // A break (nothing at all in a week) is handled by the return-from-break rule, not here.
  if (done.some((n) => n === 0)) return null;
  const typical = Math.max(2, Math.round(done.reduce((a, b) => a + b, 0) / WEEKS));
  const target = Math.min(typical, weekdays.length);
  // Days they actually train most; planned days win ties so the plan moves as little as possible.
  const ranked = [0, 1, 2, 3, 4, 5, 6]
    .filter((d) => byWeekday[d]! > 0 || planned.has(d))
    .sort((a, b) => byWeekday[b]! - byWeekday[a]! || Number(planned.has(b)) - Number(planned.has(a)) || a - b);
  const suggested = ranked.slice(0, target).sort((a, b) => a - b);
  if (suggested.length < target) return null;

  const fewer = done.every((n) => n < weekdays.length) && target < weekdays.length;
  // Moved: a weekday off the plan was trained in at least 2 of 3 weeks while a planned one was never used.
  const offPlanHabit = [0, 1, 2, 3, 4, 5, 6].some((d) => !planned.has(d) && byWeekday[d]! >= 2);
  const unusedPlanned = weekdays.some((d) => byWeekday[d] === 0);
  const same = suggested.length === weekdays.length && suggested.every((d) => planned.has(d));
  if (fewer) return { kind: 'fewer', current: [...weekdays].sort((a, b) => a - b), suggested, done };
  if (offPlanHabit && unusedPlanned && !same) return { kind: 'move', current: [...weekdays].sort((a, b) => a - b), suggested, done };
  return null;
}
