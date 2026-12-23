/** Loads everything the planner needs for one account in a single D1 batch. */
import {
  EquipmentSetting,
  HiddenExercise,
  ProfileData,
  Restriction,
  type Program,
  type SetLog,
  type Setting,
} from '@reprhythm/contracts';
import type { ExerciseHistoryEntry, HistoryRecord, PlanningContext } from '@reprhythm/planning';
import type { Env } from './env.js';

export interface DayOverride {
  setting?: Setting;
  minutesCap?: number | null;
  readiness?: 'normal' | 'lighter';
  swaps?: Record<string, string>;
  removed?: string[];
}

export interface WorkoutRow {
  id: string;
  program_id: string;
  local_date: string;
  time_zone: string;
  slot_index: number;
  status: 'active' | 'completed' | 'partial' | 'skipped';
  revision: number;
  snapshot: string;
  one_tap: number;
  effort_feedback: string | null;
  started_at: string | null;
  finished_at: string | null;
}

export interface UserState {
  accountId: string;
  profile: ProfileData | null;
  profileRevision: number;
  equipment: { gym: EquipmentSetting | null; home: EquipmentSetting | null };
  restrictions: Restriction[];
  hidden: HiddenExercise[];
  program: Program | null;
  workouts: WorkoutRow[];
  sets: (SetLog & { workoutId: string })[];
  /** Name and role, read in the same batch so Today needs no extra round trip. */
  account: { preferredName: string | null; role: string } | null;
  /** Exercises chosen for planned movements (D-45). */
  pins: ExercisePin[];
  /** Starting weights saved by an assistant (D-47): "last time" until real sets are logged. */
  workingWeights: { exerciseId: string; loadKg: number; reps: number; setOn: string }[];
}

export interface ExercisePin {
  slotCode: string;
  itemKey: string;
  pattern: string;
  exerciseId: string;
  setting: Setting;
}

/** Pins with this pattern are extras the person added to a session (D-46), not choices for a planned movement. */
export const EXTRA = 'extra';

/** Extras added to one session for one place, in the order they were added. */
export function extrasFor(state: Pick<UserState, 'pins'>, setting: Setting, slotCode: string): { key: string; exerciseId: string }[] {
  return state.pins
    .filter((p) => p.pattern === EXTRA && p.setting === setting && p.slotCode === slotCode)
    .sort((a, b) => a.itemKey.localeCompare(b.itemKey))
    .map((p) => ({ key: p.itemKey, exerciseId: p.exerciseId }));
}

/** Item key → chosen exercise for one place, matched to the current plan by key, else by the slot's same movement. */
export function pinsFor(state: Pick<UserState, 'pins' | 'program'>, setting: Setting): Record<string, string> {
  const out: Record<string, string> = {};
  const slots = state.program?.body.slots ?? [];
  for (const pin of state.pins) {
    if (pin.setting !== setting || pin.pattern === EXTRA) continue;
    const slot = slots.find((x) => x.slotCode === pin.slotCode);
    if (!slot) continue;
    const item = slot.items.find((i) => i.key === pin.itemKey && i.pattern === pin.pattern) ?? slot.items.find((i) => i.pattern === pin.pattern && !out[i.key]);
    if (item && !out[item.key]) out[item.key] = pin.exerciseId;
  }
  return out;
}

export async function loadUserState(env: Env, accountId: string): Promise<UserState> {
  const db = env.DB;
  const [p, eq, r, h, prog, w, s, a, pn, ww] = await db.batch([
    db.prepare('SELECT data, revision FROM profiles WHERE account_id = ?').bind(accountId),
    db.prepare('SELECT data FROM equipment_settings WHERE account_id = ?').bind(accountId),
    db.prepare('SELECT data FROM restrictions WHERE account_id = ?').bind(accountId),
    db.prepare('SELECT exercise_id, reason, created_at FROM hidden_exercises WHERE account_id = ?').bind(accountId),
    db.prepare("SELECT * FROM programs WHERE account_id = ? AND status = 'active'").bind(accountId),
    db.prepare('SELECT * FROM workouts WHERE account_id = ? ORDER BY local_date DESC LIMIT 120').bind(accountId),
    db.prepare(
      `SELECT id, workout_id, item_key, exercise_id, set_index, reps, load_kg, band_level, duration_s, rir, logged_at
         FROM set_logs WHERE account_id = ? AND deleted_at IS NULL ORDER BY logged_at DESC LIMIT 1500`,
    ).bind(accountId),
    db.prepare('SELECT preferred_name, role FROM accounts WHERE id = ?').bind(accountId),
    db.prepare('SELECT slot_code, item_key, pattern, exercise_id, setting FROM exercise_pins WHERE account_id = ? ORDER BY created_at').bind(accountId),
    db.prepare('SELECT exercise_id, load_kg, reps, set_on FROM working_weights WHERE account_id = ?').bind(accountId),
  ]);
  const accRow = a?.results[0] as { preferred_name: string | null; role: string } | undefined;
  const profileRow = p!.results[0] as { data: string; revision: number } | undefined;
  const equipment: UserState['equipment'] = { gym: null, home: null };
  for (const row of eq!.results as { data: string }[]) {
    const e = EquipmentSetting.parse(JSON.parse(row.data));
    equipment[e.setting] = e;
  }
  const progRow = prog!.results[0] as Record<string, string | number | null> | undefined;
  return {
    accountId,
    account: accRow ? { preferredName: accRow.preferred_name, role: accRow.role } : null,
    workingWeights: ((ww?.results ?? []) as { exercise_id: string; load_kg: number; reps: number; set_on: string }[]).map((x) => ({ exerciseId: x.exercise_id, loadKg: x.load_kg, reps: x.reps, setOn: x.set_on })),
    pins: ((pn?.results ?? []) as { slot_code: string; item_key: string; pattern: string; exercise_id: string; setting: Setting }[]).map((x) => ({ slotCode: x.slot_code, itemKey: x.item_key, pattern: x.pattern, exerciseId: x.exercise_id, setting: x.setting })),
    profile: profileRow ? ProfileData.parse(JSON.parse(profileRow.data)) : null,
    profileRevision: profileRow?.revision ?? 0,
    equipment,
    restrictions: (r!.results as { data: string }[]).map((x) => Restriction.parse(JSON.parse(x.data))),
    hidden: (h!.results as { exercise_id: string; reason: 'dislike' | 'pain'; created_at: string }[]).map((x) =>
      HiddenExercise.parse({ exerciseId: x.exercise_id, reason: x.reason, createdAt: x.created_at }),
    ),
    program: progRow
      ? {
          id: String(progRow.id),
          revision: Number(progRow.revision),
          status: 'active',
          source: progRow.source as Program['source'],
          templateId: (progRow.template_id as string | null) ?? null,
          model: (progRow.model as string | null) ?? null,
          promptVersion: (progRow.prompt_version as string | null) ?? null,
          catalogRelease: String(progRow.catalog_release),
          policyVersion: String(progRow.policy_version),
          inputSignature: String(progRow.input_signature),
          startDate: String(progRow.start_date),
          body: JSON.parse(String(progRow.body)),
          createdAt: String(progRow.created_at),
        }
      : null,
    workouts: w!.results as unknown as WorkoutRow[],
    sets: (s!.results as Record<string, unknown>[]).map((x) => ({
      id: String(x.id),
      workoutId: String(x.workout_id),
      itemKey: String(x.item_key),
      exerciseId: String(x.exercise_id),
      setIndex: Number(x.set_index),
      reps: (x.reps as number | null) ?? null,
      loadKg: (x.load_kg as number | null) ?? null,
      bandLevel: (x.band_level as string | null) ?? null,
      durationSeconds: (x.duration_s as number | null) ?? null,
      rir: (x.rir as number | null) ?? null,
      loggedAt: String(x.logged_at),
    })),
  };
}

export function planningContext(state: UserState, setting: Setting): PlanningContext | null {
  const eq = state.equipment[setting];
  if (!eq) return null;
  return {
    setting,
    inventory: new Set(['bodyweight', ...eq.items]),
    restrictions: state.restrictions,
    hidden: state.hidden,
  };
}

export function historyRecords(state: UserState): HistoryRecord[] {
  return state.workouts.map((w) => ({ localDate: w.local_date, slotIndex: w.slot_index, status: w.status }));
}

/** Newest-first per-exercise history from recorded sets only. */
export function historyLookup(state: UserState): (exerciseId: string) => ExerciseHistoryEntry[] {
  const byWorkout = new Map(state.workouts.map((w) => [w.id, w]));
  const cache = new Map<string, ExerciseHistoryEntry[]>();
  return (exerciseId) => {
    const hit = cache.get(exerciseId);
    if (hit) return hit;
    const groups = new Map<string, ExerciseHistoryEntry>();
    for (const s of state.sets) {
      if (s.exerciseId !== exerciseId) continue;
      const w = byWorkout.get(s.workoutId);
      if (!w) continue;
      let g = groups.get(s.workoutId);
      if (!g) {
        g = { workoutId: s.workoutId, localDate: w.local_date, effortFeedback: (w.effort_feedback as ExerciseHistoryEntry['effortFeedback']) ?? null, sets: [] };
        groups.set(s.workoutId, g);
      }
      g.sets.push(s);
    }
    const list = [...groups.values()].sort((a, b) => (a.localDate < b.localDate ? 1 : -1));
    for (const g of list) g.sets.sort((a, b) => a.setIndex - b.setIndex);
    // No logged sets yet: a saved starting weight stands in as last time (D-47).
    const ww = list.length ? undefined : (state.workingWeights ?? []).find((x) => x.exerciseId === exerciseId);
    if (ww) list.push({ workoutId: 'working_weight', localDate: ww.setOn, effortFeedback: null, sets: [{ id: 'working_weight', itemKey: '', exerciseId, setIndex: 0, reps: ww.reps, loadKg: ww.loadKg, bandLevel: null, durationSeconds: null, rir: null, loggedAt: `${ww.setOn}T00:00:00.000Z` }] });
    cache.set(exerciseId, list);
    return list;
  };
}
