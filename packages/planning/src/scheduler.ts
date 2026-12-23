/**
 * Deterministic local-day scheduler (v0.2 §6 daily rules 1–2, PLN-07/08/09).
 *
 * - The program is an ordered slot sequence; weekdays decide WHEN training happens.
 * - The next slot follows the last completed/partial workout, so missed days
 *   never double up: the pending slot simply moves to the next training day.
 * - Explicit skips do not advance the sequence (the slot moves forward).
 * - Unlogged past days are unknown, never "missed"; the most recent one after
 *   the last logged workout is offered for a quick correction.
 */
import { addDays, daysBetween, isoWeekday } from './dates.js';

export interface ScheduleProgram {
  startDate: string;
  slotCount: number;
  blockWeeks: number;
}

export interface HistoryRecord {
  localDate: string;
  slotIndex: number;
  status: 'planned' | 'active' | 'completed' | 'partial' | 'skipped';
}

export interface DayResolution {
  kind: 'training' | 'rest';
  /** Slot to train today (training days) or next (rest days). */
  slotIndex: number;
  week: number;
  /** 1 for the first block; blocks repeat after blockWeeks (spec §6 rule 7). */
  block: number;
  /** Existing record for today, if any. */
  todayRecord: HistoryRecord | null;
  reconciliationDate: string | null;
  nextTrainingDate: string | null;
}

export const CORRECTION_WINDOW_DAYS = 7;

/**
 * Where a date sits in the program's blocks. Blocks repeat: after the last
 * (lighter) week the next block starts again at week 1, so nobody stays on a
 * lighter week once a block ends. Loads keep progressing from history.
 */
export function blockPosition(startDate: string, date: string, blockWeeks: number): { block: number; week: number } {
  const weeks = Math.max(0, Math.floor(daysBetween(startDate, date) / 7));
  const len = Math.max(1, blockWeeks);
  return { block: Math.floor(weeks / len) + 1, week: (weeks % len) + 1 };
}

const credited = (s: HistoryRecord['status']) => s === 'completed' || s === 'partial';

export function nextSlotIndex(program: ScheduleProgram, history: readonly HistoryRecord[], before: string): number {
  const done = history
    .filter((h) => credited(h.status) && h.localDate < before && h.localDate >= program.startDate)
    .sort((a, b) => (a.localDate < b.localDate ? -1 : a.localDate > b.localDate ? 1 : 0));
  const last = done[done.length - 1];
  return last ? (last.slotIndex + 1) % program.slotCount : 0;
}

export function resolveDay(
  program: ScheduleProgram,
  weekdays: readonly number[],
  history: readonly HistoryRecord[],
  today: string,
): DayResolution {
  const todayRecord = history.find((h) => h.localDate === today) ?? null;
  const isTrainingDay = weekdays.includes(isoWeekday(today));
  const { block, week } = blockPosition(program.startDate, today, program.blockWeeks);
  const slotIndex = todayRecord ? todayRecord.slotIndex : nextSlotIndex(program, history, today);

  // Reconciliation: most recent scheduled training day before today, inside the
  // correction window, on/after program start, with no record at all, and not
  // older than the latest recorded workout.
  const lastRecorded = history
    .filter((h) => h.localDate < today)
    .reduce<string | null>((m, h) => (m === null || h.localDate > m ? h.localDate : m), null);
  let reconciliationDate: string | null = null;
  for (let d = 1; d <= CORRECTION_WINDOW_DAYS; d++) {
    const date = addDays(today, -d);
    if (date < program.startDate) break;
    if (lastRecorded !== null && date <= lastRecorded) break;
    if (weekdays.includes(isoWeekday(date)) && !history.some((h) => h.localDate === date)) {
      reconciliationDate = date;
      break;
    }
  }

  let nextTrainingDate: string | null = null;
  // The first scheduled day on or after the plan's start (a plan can start a few days ahead).
  for (let d = 1; d <= 60; d++) {
    const date = addDays(today, d);
    if (date >= program.startDate && weekdays.includes(isoWeekday(date))) {
      nextTrainingDate = date;
      break;
    }
  }

  return {
    kind: isTrainingDay || (todayRecord !== null && todayRecord.status !== 'planned') ? 'training' : 'rest',
    slotIndex,
    week,
    block,
    todayRecord,
    reconciliationDate,
    nextTrainingDate,
  };
}
