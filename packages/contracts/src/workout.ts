/** Workout (session) snapshots, set logs and the Today view (v0.2 §6, §9, §10). */
import { z } from 'zod';
import { EffortCode, LoadType, Role, Setting, Target } from './taxonomy.js';
import { LocalDate } from './profile.js';
import { PoseSet } from './pose.js';

export const WorkoutStatus = z.enum(['planned', 'active', 'completed', 'partial', 'skipped']);
export type WorkoutStatus = z.infer<typeof WorkoutStatus>;

export const WorkoutItem = z.object({
  key: z.string(),
  role: Role,
  exerciseId: z.string(),
  exerciseVersion: z.number().int(),
  name: z.string(),
  sets: z.number().int().min(1),
  repsMin: z.number().int().nullable(),
  repsMax: z.number().int().nullable(),
  durationSeconds: z.number().int().nullable(),
  restSeconds: z.number().int(),
  effort: EffortCode,
  rirTarget: z.number().int().nullable(),
  loadType: LoadType,
  /** Suggested next load from recorded evidence; null = user chooses. */
  suggestedLoadKg: z.number().nullable(),
  suggestedBandLevel: z.string().nullable(),
  /** Why this item looks the way it does (one line each). */
  notes: z.array(z.string()).default([]),
  setup: z.array(z.string()),
  cues: z.array(z.string()),
  pose: PoseSet.nullable(),
  alt: z.object({ start: z.string(), finish: z.string() }).nullable(),
  youtubeUrl: z.string().nullable(),
  /** Set when this item replaced the program's choice. */
  substitutedFrom: z.string().nullable().default(null),
  /** Name of the exercise this one takes over from for the current block (D-39 rotation). */
  rotatedFrom: z.string().nullable().default(null),
  /** Every exercise this item held earlier today (swaps), so sets logged before a later swap still fit. */
  earlierExerciseIds: z.array(z.string()).default([]),
  /** Main muscles of each exercise this item held earlier today, saved at the swap so past counts never depend on the live catalog. */
  earlierMainTargets: z.record(z.string(), z.array(Target)).default({}),
  /** Display name of each exercise this item held earlier today, saved at the swap. */
  earlierNames: z.record(z.string(), z.string()).default({}),
  /** Estimated seconds for this item including rest/setup. */
  estimatedSeconds: z.number().int(),
  /** Main working muscles, for the illustration highlight. */
  targets: z.array(Target).default([]),
  /** Muscles this lift trains most directly (prime movers among the reviewed targets): drawn in red with a "Targets" label. */
  mainTargets: z.array(Target).default([]),
  /** Reps or time count for each side (one-side and alternating exercises). */
  perSide: z.boolean().default(false),
});
export type WorkoutItem = z.infer<typeof WorkoutItem>;

export const SetLog = z.object({
  id: z.string(),
  itemKey: z.string(),
  exerciseId: z.string(),
  setIndex: z.number().int().min(0).max(50),
  reps: z.number().int().min(0).max(200).nullable(),
  loadKg: z.number().min(0).max(500).nullable(),
  bandLevel: z.string().max(24).nullable(),
  durationSeconds: z.number().int().min(0).max(7200).nullable(),
  rir: z.number().int().min(0).max(10).nullable(),
  loggedAt: z.string(),
});
export type SetLog = z.infer<typeof SetLog>;

export const Workout = z.object({
  id: z.string(),
  localDate: LocalDate,
  timeZone: z.string(),
  programId: z.string(),
  slotIndex: z.number().int(),
  slotCode: z.string(),
  title: z.string(),
  setting: Setting,
  minutesCap: z.number().int().nullable(),
  status: WorkoutStatus,
  revision: z.number().int(),
  estimatedMinutes: z.number().int(),
  items: z.array(WorkoutItem),
  /** Items dropped to fit the time cap (keys). */
  droppedItems: z.array(z.object({ key: z.string(), name: z.string(), reason: z.string() })).default([]),
  explanation: z.array(z.string()).default([]),
  sets: z.array(SetLog).default([]),
  startedAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  oneTap: z.boolean().default(false),
  effortFeedback: z.enum(['easy', 'about_right', 'too_hard']).nullable(),
  /** Finished workouts: muscles trained directly, with logged working sets each (warm-ups and cardio left out). */
  musclesTrained: z.array(z.object({ target: Target, sets: z.number().int() })).default([]),
});
export type Workout = z.infer<typeof Workout>;

export const TodayState = z.enum([
  'needs_name',
  'needs_onboarding',
  'preparing_program',
  /** No approved exercises fit this person's kit yet: nothing to prescribe. */
  'no_coverage',
  'workout',
  'active',
  'done',
  'rest',
]);
export type TodayState = z.infer<typeof TodayState>;

export const TodayView = z.object({
  preferredName: z.string().nullable(),
  /** Display units from the profile; loads are always stored in kg. */
  units: z.enum(['metric', 'imperial']).default('metric'),
  localDate: LocalDate,
  timeZone: z.string(),
  state: TodayState,
  workout: Workout.nullable(),
  /** Next training day when resting. */
  nextTraining: z.object({ localDate: LocalDate, title: z.string() }).nullable(),
  /** "Did you train on …?" prompt for the most recent unlogged planned day. */
  reconciliation: z.object({ localDate: LocalDate, title: z.string() }).nullable(),
  program: z.object({
    id: z.string(), summary: z.string(), week: z.number().int(), blockWeeks: z.number().int(), source: z.string(),
    /** 1 for the first block; blocks repeat after blockWeeks. */
    block: z.number().int().default(1),
    /** In the first week of a new block: how the previous block went (spec §6 rule 7). */
    lastBlock: z.object({ done: z.number().int(), planned: z.number().int(), changes: z.array(z.object({ from: z.string(), to: z.string(), day: z.string().nullable().default(null) })).max(40).default([]) }).nullable().default(null),
  }).nullable(),
  /** Repeated schedule mismatch: a suggested schedule the person can accept (spec §7). */
  checkIn: z.object({
    kind: z.enum(['fewer', 'move']), current: z.array(z.number().int()), suggested: z.array(z.number().int()), done: z.array(z.number().int()),
    profileRevision: z.number().int(),
  }).nullable().default(null),
  isReviewer: z.boolean(),
  /** Today's planned workout was changed (place, time, energy, swaps, removals): Undo applies. */
  edited: z.boolean().default(false),
  /** Trained on a rest day by choice; undo goes back to resting. */
  extraDay: z.boolean().default(false),
  /** Today's energy choice for a planned workout. */
  readiness: z.enum(['normal', 'lighter']).default('normal'),
});
export type TodayView = z.infer<typeof TodayView>;
