import { describe, expect, it } from 'vitest';
import { REMINDER_TEXT, missedScheduledDays, nextDueUtc, reminderKind, zonedTimeToUtc } from '../src/reminders.js';

describe('reminder timing', () => {
  it('converts Karachi wall time (UTC+5, no DST)', () => {
    expect(zonedTimeToUtc('2026-12-21', '18:30', 'Asia/Karachi').toISOString()).toBe('2026-12-21T13:30:00.000Z');
  });
  it('handles DST in London both sides', () => {
    expect(zonedTimeToUtc('2026-01-10', '07:00', 'Europe/London').toISOString()).toBe('2026-01-10T07:00:00.000Z');
    expect(zonedTimeToUtc('2026-07-10', '07:00', 'Europe/London').toISOString()).toBe('2026-07-10T06:00:00.000Z');
  });
  it('moves a time skipped by a DST jump forward', () => {
    // 2026-03-29 01:30 does not exist in London.
    expect(zonedTimeToUtc('2026-03-29', '01:30', 'Europe/London').toISOString()).toBe('2026-03-29T01:30:00.000Z');
  });
  it('next due is today if still ahead, otherwise tomorrow', () => {
    const now = new Date('2026-12-21T10:00:00Z'); // 15:00 Karachi
    expect(nextDueUtc('18:00', 'Asia/Karachi', now).toISOString()).toBe('2026-12-21T13:00:00.000Z');
    expect(nextDueUtc('07:00', 'Asia/Karachi', now).toISOString()).toBe('2026-12-22T02:00:00.000Z');
    expect(nextDueUtc('15:00', 'Asia/Karachi', now).toISOString()).toBe('2026-12-22T10:00:00.000Z');
  });
});

describe('missed sessions (REM-02)', () => {
  const monWedFri = [0, 2, 4];
  it('counts scheduled days since the last counted workout', () => {
    // Today Mon 2026-12-21; last workout Mon 12-14; missed Wed 16 and Fri 18.
    expect(missedScheduledDays(monWedFri, '2026-12-21', new Set(['2026-12-14']), '2026-11-01')).toBe(2);
  });
  it('an unscheduled workout ends the count', () => {
    expect(missedScheduledDays(monWedFri, '2026-12-21', new Set(['2026-12-19']), '2026-11-01')).toBe(0);
  });
  it('never counts before the program start', () => {
    expect(missedScheduledDays(monWedFri, '2026-12-21', new Set(), '2026-12-18')).toBe(1);
  });
  it('sends the follow-up once, at the threshold', () => {
    expect(reminderKind({ todayIsTraining: true, daily: false, missedPrompt: true, missed: 2 })).toBe('missed');
    expect(reminderKind({ todayIsTraining: true, daily: false, missedPrompt: true, missed: 3 })).toBeNull();
    expect(reminderKind({ todayIsTraining: true, daily: true, missedPrompt: true, missed: 3 })).toBe('daily');
    expect(reminderKind({ todayIsTraining: false, daily: true, missedPrompt: true, missed: 2 })).toBeNull();
  });
  it('lock-screen text never carries personal details', () => {
    for (const t of Object.values(REMINDER_TEXT)) expect(`${t.title} ${t.body}`).not.toMatch(/kcal|calorie|weight|goal|glute|fat|pain|blood|\d/i);
  });
});
