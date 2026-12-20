import { describe, expect, it } from 'vitest';
import { addDays, isoWeekday, scheduleCheckIn } from '../src/index.js';

const today = '2026-12-21'; // a Monday
const start = '2026-11-01';
/** Dates in the last three weeks falling on these weekdays (0 = Monday). */
const on = (days: number[], weeks = 3) => {
  const out = new Set<string>();
  for (let i = 1; i <= 7 * weeks; i++) {
    const d = addDays(today, -i);
    if (days.includes(isoWeekday(d))) out.add(d);
  }
  return out;
};

describe('schedule check-in', () => {
  it('training on plan: no check-in', () => {
    expect(scheduleCheckIn({ weekdays: [0, 2, 4], startDate: start, today, counted: on([0, 2, 4]) })).toBeNull();
  });
  it('planned 5, trained 3 every week: suggests the 3 days actually used', () => {
    const r = scheduleCheckIn({ weekdays: [0, 1, 2, 3, 4], startDate: start, today, counted: on([0, 2, 4]) });
    expect(r).toEqual({ kind: 'fewer', current: [0, 1, 2, 3, 4], suggested: [0, 2, 4], done: [3, 3, 3] });
  });
  it('trains Saturday instead of Friday every week: suggests moving', () => {
    const r = scheduleCheckIn({ weekdays: [0, 2, 4], startDate: start, today, counted: on([0, 2, 5]) });
    expect(r?.kind).toBe('move');
    expect(r?.suggested).toEqual([0, 2, 5]);
  });
  it('one short week is not a pattern', () => {
    const counted = on([0, 2, 4]);
    counted.delete(addDays(today, -3)); // drop one Friday
    expect(scheduleCheckIn({ weekdays: [0, 2, 4], startDate: start, today, counted })).toBeNull();
  });
  it('a week with nothing (a break) and a new plan are left alone', () => {
    const counted = on([0, 2], 2);
    expect(scheduleCheckIn({ weekdays: [0, 2, 4], startDate: start, today, counted })).toBeNull();
    expect(scheduleCheckIn({ weekdays: [0, 1, 2, 3, 4], startDate: addDays(today, -10), today, counted: on([0, 2, 4]) })).toBeNull();
  });
});
