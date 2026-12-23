/** The week's plan as the app shows it (plan sheet, PDF, AI connector, previews). */
import type { Program, Setting } from '@reprhythm/contracts';
import { addDays, blockPosition, isoWeekday, nextSlotIndex, type CatalogView } from '@reprhythm/planning';
import type { Env } from './env.js';
import { historyRecords, type UserState } from './state.js';
import { buildForDay, todayFor } from './service.js';

export function planSheet(env: Env, state: UserState & { program: Program }, catalog: CatalogView, setting?: Setting) {
  const program = state.program;
  const p = state.profile!;
  const today = todayFor(state).date;
  const from = program.startDate > today ? program.startDate : today;
  const week = blockPosition(program.startDate, from, program.body.blockWeeks).week;
  const n = program.body.slots.length;
  // Which days each session falls on in the coming week, starting from the next one due.
  const first = nextSlotIndex({ startDate: program.startDate, slotCount: n, blockWeeks: program.body.blockWeeks }, historyRecords(state), from);
  const days = new Map<number, number[]>();
  let k = 0;
  for (let d = 0; d < 7; d++) {
    const wd = isoWeekday(addDays(from, d));
    if (!p.weekdays.includes(wd)) continue;
    const slot = (first + k++) % n;
    days.set(slot, [...(days.get(slot) ?? []), wd]);
  }
  const order = [...Array(n).keys()].map((i) => (first + i) % n);
  const override = setting ? { setting } : {};
  const sessions = order.map((slot) => {
    const b = buildForDay(env, state, catalog, slot, week, override, from);
    const items = (b?.built.items ?? []).filter((i) => i.role !== 'warmup').map((i) => ({
      name: i.name, role: i.role, sets: i.sets, repsMin: i.repsMin, repsMax: i.repsMax, durationSeconds: i.durationSeconds, restSeconds: i.restSeconds,
      rirTarget: i.rirTarget, pose: i.pose, alt: i.alt, mainTargets: i.mainTargets, loadType: i.loadType, key: i.key, exerciseId: i.exerciseId, perSide: i.perSide,
      notes: i.notes,
    }));
    return { slotCode: program.body.slots[slot]!.slotCode, title: program.body.slots[slot]!.title, weekdays: days.get(slot) ?? [], minutes: b?.built.estimatedMinutes ?? null, setting: b?.setting ?? p.defaultSetting, items };
  });
  return { startDate: program.startDate, blockWeeks: program.body.blockWeeks, sessions };
}
