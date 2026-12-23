import { z } from 'zod';
import { EquipmentId, Experience, Goal, RestrictionCode, Setting, Target } from './taxonomy.js';

export const LocalDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export type LocalDate = z.infer<typeof LocalDate>;

export const TimeZone = z.string().min(1).max(64).refine((tz) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, 'invalid IANA time zone');

export const PreferredName = z.string().trim().min(1).max(40);

/** Weekday numbers: 0 = Monday … 6 = Sunday (ISO order). */
export const Weekday = z.number().int().min(0).max(6);

export const ProfileData = z.object({
  ageYears: z.number().int().min(18).max(100),
  goals: z.array(Goal).min(1).max(4),
  primaryGoal: Goal,
  focusAreas: z.array(Target).max(4).default([]),
  startingPoint: z.enum(['muscular', 'muscle_some_fat', 'average', 'fairly_lean', 'extra_weight', 'unsure']).nullable().default(null),
  experience: Experience,
  yearsTrained: z.number().int().min(0).max(60).nullable().default(null),
  weekdays: z.array(Weekday).min(1).max(7),
  /** First day of the person's week for weekly counts (0 = Monday … 6 = Sunday); null = Monday. */
  weekStartsOn: Weekday.nullable().default(null),
  sessionMinutes: z.number().int().min(15).max(150),
  defaultSetting: Setting,
  timeZone: TimeZone,
  units: z.enum(['metric', 'imperial']).default('metric'),
  baselineActivity: z.enum(['mostly_sitting', 'on_feet_some', 'on_feet_most', 'physical_job']).nullable().default(null),
  heightCm: z.number().min(120).max(230).nullable().default(null),
  weightKg: z.number().min(35).max(300).nullable().default(null),
  /** Input for sex-specific energy equations only; null = target unavailable. */
  equationSex: z.enum(['male', 'female']).nullable().default(null),
});
export type ProfileData = z.infer<typeof ProfileData>;

export const BandLevels = z.array(z.string().trim().min(1).max(24)).max(8);

export const EquipmentSetting = z.object({
  setting: Setting,
  items: z.array(EquipmentId).max(80),
  /** User's own labels for band tension, lightest → heaviest. */
  bandLevels: z.object({ mini: BandLevels.default([]), long: BandLevels.default([]) }).default({ mini: [], long: [] }),
});
export type EquipmentSetting = z.infer<typeof EquipmentSetting>;

export const Restriction = z.object({
  id: z.string(),
  code: RestrictionCode,
  status: z.enum(['active', 'resolved']),
  duration: z.enum(['temporary', 'ongoing']),
  /** Private note; never sent to Claude, telemetry or the scheduler. */
  note: z.string().max(280).nullable().default(null),
  clinicianProvided: z.boolean().default(false),
  /** For pain reports tied to an exercise. */
  exerciseId: z.string().nullable().default(null),
  similarityGroup: z.string().nullable().default(null),
  startedOn: LocalDate,
  resolvedOn: LocalDate.nullable().default(null),
});
export type Restriction = z.infer<typeof Restriction>;

export const RestrictionInput = Restriction.pick({ code: true, duration: true, note: true, clinicianProvided: true });

export const HiddenExercise = z.object({
  exerciseId: z.string(),
  reason: z.enum(['dislike', 'pain']),
  createdAt: z.string(),
});
export type HiddenExercise = z.infer<typeof HiddenExercise>;

/** Editable full commercial gym preset (user instruction #5). */
export const FULL_GYM_PRESET: EquipmentId[] = [
  'bodyweight', 'floor_mat', 'wall', 'step_or_box', 'flat_bench', 'adjustable_bench',
  'mini_loop_band', 'long_loop_band', 'dumbbell', 'kettlebell', 'barbell', 'ez_bar', 'trap_bar', 'weight_plate',
  'squat_rack', 'bench_press_station', 'landmine', 'preacher_bench', 'cable_station', 'dual_cable_crossover',
  'smith_machine', 'leg_press', 'hack_squat', 'leg_extension', 'lying_leg_curl', 'seated_leg_curl',
  'hip_thrust_machine', 'hip_abduction_machine', 'hip_adduction_machine', 'glute_kickback_machine',
  'standing_calf_raise_machine', 'seated_calf_raise_machine', 'chest_press_machine', 'incline_chest_press_machine',
  'pec_deck', 'shoulder_press_machine', 'lateral_raise_machine', 'lat_pulldown', 'seated_row_machine',
  'chest_supported_row_machine', 'assisted_pullup_machine', 'back_extension_bench', 'ab_crunch_machine',
  'pullup_bar', 'dip_station', 'medicine_ball', 'stability_ball', 'ab_wheel',
  'treadmill', 'stationary_bike', 'rowing_machine', 'elliptical', 'stair_climber',
];

export const HOME_BANDS_PRESET: EquipmentId[] = ['bodyweight', 'floor_mat', 'wall', 'chair', 'mini_loop_band'];
