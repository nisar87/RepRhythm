import type { EquipmentId, Experience, MovementPattern, Role, Setting, Target } from '@reprhythm/contracts';

/**
 * Runtime coverage gaps (spec §5). When a planned item has no eligible exercise
 * here, the builder emits a GapEvent. The worker turns it into a coarse,
 * generalized key: catalog revision, setting, kit category, role, movement,
 * main muscle, time band and experience bucket. Nothing personal goes in:
 * no account, dates, names, notes, measurements or restriction codes. A gap
 * caused by a personal limit is recorded only as the generic cause
 * "restriction"; one caused by a hidden exercise is not recorded at all.
 */
export interface GapEvent {
  role: Role;
  pattern: MovementPattern;
  target: Target;
  /** Ineligibility reason of the planned exercise, when known. */
  reason: string | null;
  /** What the builder did instead. */
  outcome: 'moved' | 'stand_in' | 'lost';
}

export type GapCause = 'equipment' | 'setting' | 'restriction' | 'review' | 'other';

export interface GapData {
  catalogRevision: number;
  setting: Setting;
  kit: string[];
  role: Role;
  pattern: MovementPattern;
  target: Target;
  timeBand: '≤30' | '31-45' | '46-60' | '>60';
  experience: 'new' | 'some' | 'experienced';
  cause: GapCause;
  outcome: GapEvent['outcome'];
}

const KIT: Partial<Record<EquipmentId, string>> = {
  mini_loop_band: 'mini_band', long_loop_band: 'long_band', tube_band_handles: 'long_band', door_anchor: 'anchor', rated_anchor_point: 'anchor',
  dumbbell: 'dumbbell', kettlebell: 'kettlebell', barbell: 'barbell', ez_bar: 'barbell', trap_bar: 'barbell', squat_rack: 'barbell', bench_press_station: 'barbell',
  flat_bench: 'bench', adjustable_bench: 'bench', step_or_box: 'step', chair: 'chair', pullup_bar: 'pullup_bar', dip_station: 'dip_station',
  cable_station: 'cable', dual_cable_crossover: 'cable', lat_pulldown: 'cable', suspension_trainer: 'suspension',
  treadmill: 'cardio', stationary_bike: 'cardio', rowing_machine: 'cardio', elliptical: 'cardio', stair_climber: 'cardio', jump_rope: 'cardio',
};
const MACHINE = /machine|press$|^leg_|_curl$|pec_deck|hack_squat|smith/;

/** Coarse kit categories: what kind of kit, not the exact list. */
export function kitCategories(items: readonly EquipmentId[]): string[] {
  const out = new Set<string>(['bodyweight']);
  for (const id of items) {
    const k = KIT[id] ?? (MACHINE.test(id) ? 'machines' : null);
    if (k) out.add(k);
  }
  return [...out].sort();
}

export function gapCause(reason: string | null): GapCause | null {
  switch (reason) {
    case 'hidden':
      return null;
    case 'missing_equipment':
      return 'equipment';
    case 'wrong_setting':
      return 'setting';
    case 'pain_blocked':
    case 'restriction_blocked':
    case 'unreviewed_for_restriction':
      return 'restriction';
    case 'not_prescribable':
      return 'review';
    default:
      return 'other';
  }
}

export const timeBand = (minutes: number): GapData['timeBand'] => (minutes <= 30 ? '≤30' : minutes <= 45 ? '31-45' : minutes <= 60 ? '46-60' : '>60');
export const experienceBucket = (e: Experience): GapData['experience'] => (e === 'beginner' ? 'new' : e === 'experienced' ? 'experienced' : 'some');

/** Generalized gap records with a stable key; hidden-exercise gaps are skipped. */
export function gapRecords(events: readonly GapEvent[], ctx: { catalogRevision: number; setting: Setting; equipment: readonly EquipmentId[]; minutes: number; experience: Experience }): { key: string; data: GapData }[] {
  const out = new Map<string, GapData>();
  for (const e of events) {
    const cause = gapCause(e.reason);
    if (!cause) continue;
    const data: GapData = {
      catalogRevision: ctx.catalogRevision,
      setting: ctx.setting,
      kit: kitCategories(ctx.equipment),
      role: e.role,
      pattern: e.pattern,
      target: e.target,
      timeBand: timeBand(ctx.minutes),
      experience: experienceBucket(ctx.experience),
      cause,
      outcome: e.outcome,
    };
    // Neither the outcome nor the catalog revision is part of the key: the same hole is one gap
    // however it was patched; the revision decides when a resolved gap may reopen (worker).
    const key = [data.setting, data.kit.join('+'), data.role, data.pattern, data.target, data.timeBand, data.experience, data.cause].join('|');
    out.set(key, data);
  }
  return [...out].map(([key, data]) => ({ key, data }));
}
