/**
 * Session builder (v0.2 §6 daily rules 3–6). Deterministic: same inputs give
 * the same workout. No Claude calls.
 */
import {
  ROLE_PRIORITY,
  type Exercise,
  type ProgramBody,
  type ProgramItem,
  type Restriction,
  type Target,
  type WorkoutItem,
} from '@reprhythm/contracts';
import { findSubstitutes, ineligibility, isEligible, lighterStandIn, type CatalogView, type PlanningContext } from './eligibility.js';
import { GENERIC_WARMUP_SECONDS, itemSeconds, type Prescription } from './duration.js';
import { suggestNext, type ExerciseHistoryEntry } from './progression.js';
import { cautionFor } from './decisions.js';
import { RESTRICTION_RULES } from './policy.js';
import { patternAccepts, progressionRule } from './templates.js';
import { muscleContribution } from './priority.js';
import type { GapEvent } from './gaps.js';
import type { Experience } from '@reprhythm/contracts';

export interface BuildInput {
  program: ProgramBody;
  slotIndex: number;
  week: number;
  /** Today's local date (enables the return-from-break rule). */
  today?: string;
  ctx: PlanningContext;
  catalog: CatalogView;
  /** Newest-first history per exercise id. */
  historyFor: (exerciseId: string) => readonly ExerciseHistoryEntry[];
  bandLevels: { mini: readonly string[]; long: readonly string[] };
  minutesCap: number | null;
  readiness?: 'normal' | 'lighter';
  /** User swaps already applied today: item key → chosen exercise id. */
  swaps?: Readonly<Record<string, string>>;
  /** Item keys the user removed today (e.g. after reporting pain). */
  removed?: ReadonlySet<string>;
  /** Training experience: picks the pre-decided progression step (D-36). */
  experience?: Experience;
  /** Imperial users get loads that exist in pounds (5 lb steps). */
  units?: 'metric' | 'imperial';
  /** This block's rotated exercises (D-39): item key → exercise id and the one it takes over from. */
  rotation?: Readonly<Record<string, { exerciseId: string; fromId: string }>>;
  /** Exercises the person chose to keep for a planned movement (D-45): item key → exercise id. Beat rotation; today's swaps beat them. */
  pins?: Readonly<Record<string, string>>;
  /** Extra exercises the person added to this session (D-46): appended last, dosed as a short finisher. */
  extras?: readonly { key: string; exerciseId: string }[];
}

/** Most extras one session takes (D-46). */
export const MAX_EXTRAS_PER_SESSION = 2;

/**
 * The planned dose of an added extra (D-46): an accessory finisher of 2 sets, 12–20 reps for wrist
 * work (small muscles, light loads) and 10–15 otherwise, 2 reps in reserve, 60 s rest. It goes last
 * and is the first thing dropped when the session must be shortened.
 */
export function extraItem(key: string, e: Exercise): ProgramItem {
  const timed = e.execution.mode === 'timed';
  const wrist = e.patterns.some((p) => p === 'wrist_flexion' || p === 'wrist_extension');
  return {
    key, role: 'accessory', pattern: e.patterns[0]!, targets: e.primaryTargets.slice(0, 3),
    gymExerciseId: e.id, homeExerciseId: e.id, sets: 2,
    repsMin: timed ? null : wrist ? 12 : 10, repsMax: timed ? null : wrist ? 20 : 15, durationSeconds: timed ? 45 : null,
    effort: 'moderate', rirTarget: timed ? null : 2, restSeconds: 60, progressionRuleId: progressionRule(e),
  };
}

export interface BuiltWorkout {
  slotCode: string;
  title: string;
  items: WorkoutItem[];
  dropped: { key: string; name: string; reason: string }[];
  /** Planned items nothing here could fill, for the catalog gap queue (no personal data). */
  gaps: GapEvent[];
  explanation: string[];
  estimatedMinutes: number;
  fitsCap: boolean;
}

export function prescriptionFor(item: ProgramItem, week: number, lighterWeek: number | null, readiness: 'normal' | 'lighter'): Prescription & { note: string | null } {
  let sets = item.sets;
  let note: string | null = null;
  if (lighterWeek !== null && week === lighterWeek) {
    sets = Math.max(1, sets - 1);
    note = 'Lighter week: one set fewer.';
  }
  if (readiness === 'lighter') {
    sets = Math.max(1, sets - 1);
    note = 'Lighter session: one set fewer, stop further from failure.';
  }
  return { sets, repsMin: item.repsMin, repsMax: item.repsMax, durationSeconds: item.durationSeconds, restSeconds: item.restSeconds, note };
}

function bandLevelsFor(e: Exercise, levels: BuildInput['bandLevels']): readonly string[] {
  const flat = e.equipment.flat();
  if (flat.includes('mini_loop_band')) return levels.mini;
  if (flat.includes('long_loop_band') || flat.includes('tube_band_handles')) return levels.long;
  return [];
}

const MAX_SETS_PER_EXERCISE = 5;

/** Reviewed primary targets that are prime movers for the lift's pattern (weight 1 under D-21); all primaries if none qualify. */
export function mainTargetsOf(e: Parameters<typeof muscleContribution>[0]): Target[] {
  const w = muscleContribution(e);
  const main = e.primaryTargets.filter((t) => (w[t] ?? 0) >= 1);
  return main.length ? main : [...e.primaryTargets];
}

/** The built item that best stands in for a planned item with no option: same pattern, else shared primary muscles. */
function closestHost(items: WorkoutItem[], planned: ProgramItem, catalog: CatalogView, setting: 'gym' | 'home', patternOnly: boolean): WorkoutItem | null {
  const open = items.filter((i) => i.role !== 'warmup' && i.role !== 'conditioning' && i.durationSeconds === null && i.sets < MAX_SETS_PER_EXERCISE);
  const samePattern = open.find((i) => patternAccepts(setting, planned.pattern, catalog.get(i.exerciseId)!));
  if (samePattern || patternOnly) return samePattern ?? null;
  const overlap = (i: WorkoutItem) => i.targets.filter((t) => planned.targets.includes(t)).length;
  const best = open.map((i) => ({ i, n: overlap(i) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)[0];
  return best?.i ?? null;
}

/** Highest reps-in-reserve floor among active restrictions (0 when none). */
/**
 * A swap or rotation can put a timed hold (a plank) where reps were planned, or the reverse.
 * The dose follows the exercise that is actually done: holds get 45 seconds and no rep or
 * reps-in-reserve target; a rep exercise in a timed slot gets 10-15 reps.
 */
export function doseFor(item: ProgramItem, exercise: Exercise): ProgramItem {
  const timed = exercise.execution.mode === 'timed';
  if (item.role === 'conditioning' || timed === (item.durationSeconds !== null)) return item;
  return timed
    ? { ...item, repsMin: null, repsMax: null, durationSeconds: 45, rirTarget: null }
    : { ...item, repsMin: 10, repsMax: 15, durationSeconds: null, rirTarget: Math.max(2, item.rirTarget ?? 2) };
}

export function rirFloor(restrictions: readonly Restriction[]): number {
  return restrictions.reduce((m, r) => (r.status === 'active' ? Math.max(m, RESTRICTION_RULES[r.code].minRir ?? 0) : m), 0);
}

export function restrictionCues(e: Exercise, restrictions: readonly Restriction[]): string[] {
  const cues = new Set<string>();
  for (const r of restrictions) {
    if (r.status !== 'active') continue;
    const cue = RESTRICTION_RULES[r.code].cue;
    if (cue && (e.demandTags.length > 0 || e.load.type !== 'none')) cues.add(cue);
  }
  return [...cues];
}

export function resolveItemExercise(
  item: ProgramItem,
  input: Pick<BuildInput, 'ctx' | 'catalog' | 'swaps' | 'rotation' | 'pins'>,
): { exercise: Exercise | null; substitutedFrom: string | null; reason: string | null; rotatedFrom?: string } {
  const { ctx, catalog } = input;
  const swapped = input.swaps?.[item.key];
  if (swapped) {
    const e = catalog.get(swapped);
    if (e && isEligible(e, ctx)) return { exercise: e, substitutedFrom: item.gymExerciseId ?? item.homeExerciseId, reason: null };
  }
  // A chosen exercise is used only while it is still allowed here (approved, kit, limits); otherwise the plan's own pick.
  const pinned = input.pins?.[item.key];
  if (pinned) {
    const e = catalog.get(pinned);
    if (e && isEligible(e, ctx)) return { exercise: e, substitutedFrom: null, reason: null };
  }
  const rotated = input.rotation?.[item.key];
  if (rotated) {
    const e = catalog.get(rotated.exerciseId);
    if (e && isEligible(e, ctx)) return { exercise: e, substitutedFrom: null, reason: null, rotatedFrom: rotated.fromId };
  }
  const preferred = ctx.setting === 'gym' ? [item.gymExerciseId, item.homeExerciseId] : [item.homeExerciseId, item.gymExerciseId];
  const original = preferred.map((id) => (id ? catalog.get(id) : undefined)).find((e): e is Exercise => !!e);
  for (const id of preferred) {
    if (!id) continue;
    const e = catalog.get(id);
    if (e && isEligible(e, ctx)) return { exercise: e, substitutedFrom: null, reason: null };
  }
  if (!original) return { exercise: null, substitutedFrom: null, reason: 'Exercise not in the current catalog' };
  const why = ineligibility(original, ctx);
  const subs = findSubstitutes({ from: original, role: item.role, ctx, catalog, limit: 1 });
  if (subs[0]) return { exercise: subs[0], substitutedFrom: original.id, reason: why };
  return { exercise: null, substitutedFrom: original.id, reason: why ?? 'no_compatible_option' };
}

/** Lighter work: fewer sets, higher reps, shorter rest. */
function standInPrescription(item: ProgramItem): Prescription & { note: string | null } {
  return { sets: Math.min(item.sets, 3), repsMin: item.durationSeconds === null ? 10 : null, repsMax: item.durationSeconds === null ? 15 : null, durationSeconds: item.durationSeconds, restSeconds: 60, note: 'Lighter stand-in: slow reps, hold the top for a second.' };
}

const REASON_TEXT: Record<string, string> = {
  wrong_setting: 'not suited to this setting',
  missing_equipment: 'needs equipment you don’t have here',
  hidden: 'you hid it',
  pain_blocked: 'you reported pain with a similar movement',
  restriction_blocked: 'it conflicts with one of your restrictions',
  unreviewed_for_restriction: 'not yet reviewed for your restriction',
  not_prescribable: 'not yet reviewed',
};

/** Plain names for template movements the plan could not fill (shown in the day's notes). */
const PATTERN_TEXT: Partial<Record<string, string>> = {
  squat: 'Squat', hinge: 'Hip hinge', lunge: 'Lunge', step_up: 'Step-up', hip_extension: 'Hip extension', hip_abduction: 'Hip abduction',
  hip_adduction: 'Hip adduction', knee_flexion: 'Leg curl', knee_extension: 'Leg extension', calf_raise: 'Calf raise',
  horizontal_push: 'Chest press', vertical_push: 'Overhead press', horizontal_pull: 'Row', vertical_pull: 'Pulldown',
  elbow_flexion: 'Biceps', elbow_extension: 'Triceps', wrist_flexion: 'Wrist curl', wrist_extension: 'Reverse wrist curl', shoulder_raise: 'Shoulder raise', rear_delt: 'Rear delts',
  shoulder_rotation: 'Shoulder rotation', scapular: 'Shoulder blades', core_anti_extension: 'Core', core_flexion: 'Core',
  core_rotation: 'Core', core_anti_rotation: 'Core', core_lateral: 'Core', carry: 'Carry', conditioning: 'Cardio', mobility: 'Mobility',
};

const STABILITY = new Set(['core_anti_extension', 'core_anti_rotation', 'core_lateral']);
export const CONTROL_NOTE = 'Slow, controlled reps: stop the set when you can no longer keep your back and hips still.';

export function buildWorkout(input: BuildInput): BuiltWorkout {
  const slot = input.program.slots[input.slotIndex % input.program.slots.length]!;
  const readiness = input.readiness ?? 'normal';
  const explanation: string[] = [];
  const dropped: BuiltWorkout['dropped'] = [];
  const items: WorkoutItem[] = [];

  const unfilled: { item: ProgramItem; name: string; substitutedFrom: string | null; at: number; reason: string | null }[] = [];
  // Movements the plan itself could not fill with this kit and these limits: listed, never silent.
  for (const [n, o] of (slot.omitted ?? []).entries()) {
    const name = PATTERN_TEXT[o.pattern] ?? o.pattern;
    dropped.push({ key: `${slot.slotCode}.omitted${n + 1}`, name, reason: 'Not possible with this equipment and your limits' });
  }
  const gaps: GapEvent[] = [];
  const make = (item0: ProgramItem, exercise: Exercise, substitutedFrom: string | null, standIn: boolean, rotatedFrom: string | null = null): WorkoutItem => {
    const item = doseFor(item0, exercise);
    const p = standIn ? standInPrescription(item) : prescriptionFor(item, input.week, input.program.lighterWeek, readiness);
    const suggestion = suggestNext(exercise, item, input.historyFor(exercise.id), bandLevelsFor(exercise, input.bandLevels), input.today, input.experience ? { experience: input.experience, role: item.role, caution: cautionFor(input.ctx.restrictions) } : undefined);
    if (input.units === 'imperial' && suggestion.loadKg !== null) {
      const last = input.historyFor(exercise.id).find((h) => h.sets.length > 0)?.sets.map((x) => x.loadKg).filter((n): n is number => n !== null) ?? [];
      const snapped = snapToPounds(suggestion.loadKg, last.length ? Math.max(...last) : null);
      if (snapped !== suggestion.loadKg) {
        const was = fmtKgText(suggestion.loadKg);
        suggestion.notes = suggestion.notes.map((n) => n.split(was).join(fmtKgText(snapped)));
        suggestion.loadKg = snapped;
      }
    }
    // A lighter week or a "go lighter" day never adds load or a harder band (audit B6):
    // the same weight as last time (about 10% less in the lighter week), and no "try more" note.
    const light = !standIn && ((input.program.lighterWeek !== null && input.week === input.program.lighterWeek) || readiness === 'lighter');
    if (light) {
      const prev = input.historyFor(exercise.id).find((h) => h.sets.length > 0);
      const lastLoads = prev?.sets.map((x) => x.loadKg).filter((n): n is number => n !== null) ?? [];
      const lastBand = prev?.sets.map((x) => x.bandLevel).find((b): b is string => !!b) ?? null;
      if (suggestion.loadKg !== null && lastLoads.length) {
        const top = Math.max(...lastLoads);
        const cap = readiness === 'lighter' ? top : Math.round(top * 0.9 * 2) / 2;
        suggestion.loadKg = Math.min(suggestion.loadKg, cap);
      }
      if (lastBand && suggestion.bandLevel && suggestion.bandLevel !== lastBand) suggestion.bandLevel = lastBand;
      suggestion.notes = suggestion.notes.filter((n) => !/\btry\b|one more rep/i.test(n));
      if (suggestion.loadKg !== null && lastLoads.length) suggestion.notes.push(`Today: ${fmtKgText(suggestion.loadKg)} or a little less — easy, clean reps.`);
    }
    // Core-stability drills are limited by control, not by fatigue: no reps-in-reserve target, slow reps instead.
    const control = exercise.execution.mode === 'reps' && exercise.patterns.some((x) => STABILITY.has(x));
    const notes = [...suggestion.notes, ...(control ? [CONTROL_NOTE] : []), ...(p.note ? [p.note] : []), ...restrictionCues(exercise, input.ctx.restrictions)];
    const rir = item.rirTarget === null || control ? null : Math.max(standIn ? 2 : 0, item.rirTarget);
    return {
      key: item.key,
      role: standIn ? 'accessory' : item.role,
      exerciseId: exercise.id,
      exerciseVersion: exercise.version,
      name: exercise.name,
      sets: p.sets,
      repsMin: p.repsMin,
      repsMax: p.repsMax,
      durationSeconds: p.durationSeconds,
      restSeconds: p.restSeconds,
      effort: readiness === 'lighter' ? 'light' : standIn ? 'moderate' : item.effort,
      rirTarget: rir === null ? null : Math.max(rirFloor(input.ctx.restrictions), readiness === 'lighter' ? Math.min(5, rir + 1) : rir),
      loadType: exercise.load.type,
      suggestedLoadKg: suggestion.loadKg,
      suggestedBandLevel: suggestion.bandLevel,
      notes,
      setup: exercise.instructions.setup,
      cues: exercise.instructions.cues,
      pose: exercise.media.pose ?? null,
      alt: exercise.media.alt ?? null,
      youtubeUrl: exercise.media.youtube?.reviewed ? exercise.media.youtube.url : null,
      substitutedFrom,
      rotatedFrom: rotatedFrom ? input.catalog.get(rotatedFrom)?.name ?? null : null,
      earlierExerciseIds: [],
      earlierMainTargets: {},
      earlierNames: {},
      estimatedSeconds: itemSeconds(exercise, p),
      targets: exercise.primaryTargets,
      mainTargets: mainTargetsOf(exercise),
      perSide: exercise.execution.laterality !== 'bilateral' || exercise.execution.perSide,
    };
  };
  for (const item of slot.items) {
    if (input.removed?.has(item.key)) {
      dropped.push({ key: item.key, name: item.key, reason: 'Removed today' });
      continue;
    }
    // Never repeat an exercise already in today's workout when substituting.
    const inUse = new Set([...(input.ctx.exclude ?? []), ...items.map((i) => i.exerciseId)]);
    const { exercise, substitutedFrom, reason, rotatedFrom } = resolveItemExercise(item, { ...input, ctx: { ...input.ctx, exclude: inUse } });
    if (!exercise) {
      const name = substitutedFrom ? input.catalog.get(substitutedFrom)?.name ?? substitutedFrom : item.key;
      unfilled.push({ item, name, substitutedFrom, at: items.length, reason: reason ?? null });
      dropped.push({ key: item.key, name, reason: `No compatible option (${REASON_TEXT[reason ?? ''] ?? 'unavailable'})` });
      continue;
    }
    if (substitutedFrom && !input.swaps?.[item.key]) {
      const from = input.catalog.get(substitutedFrom);
      explanation.push(`${exercise.name} replaces ${from?.name ?? substitutedFrom} — ${REASON_TEXT[reason ?? ''] ?? 'compatible option'}.`);
    }
    items.push(make(item, exercise, substitutedFrom, false, rotatedFrom ?? null));
  }

  // Extras the person added (D-46): only while allowed here, never a stand-in, never twice in a session.
  for (const x of (input.extras ?? []).slice(0, MAX_EXTRAS_PER_SESSION)) {
    const e = input.catalog.get(x.exerciseId);
    if (!e) continue;
    if (input.removed?.has(x.key)) {
      dropped.push({ key: x.key, name: e.name, reason: 'Removed today' });
      continue;
    }
    const swappedId = input.swaps?.[x.key];
    const swapped = swappedId ? input.catalog.get(swappedId) : undefined;
    const inUse = new Set([...(input.ctx.exclude ?? []), ...items.map((i) => i.exerciseId)]);
    const pick = swapped && isEligible(swapped, input.ctx) && !inUse.has(swapped.id) ? swapped : isEligible(e, input.ctx) && !inUse.has(e.id) ? e : null;
    if (!pick) {
      dropped.push({ key: x.key, name: e.name, reason: inUse.has(e.id) ? 'Already in this session' : 'Not possible here with this equipment and your limits' });
      continue;
    }
    const it = make(extraItem(x.key, e), pick, pick.id === e.id ? null : e.id, false);
    it.notes.push('Extra you added: dropped first when time is short.');
    items.push(it);
  }

  // Keep the planned dose when an exercise has no option here: its sets move to
  // the same movement if one is left (up to 5 sets); otherwise a lighter
  // accessory trains the same muscles; otherwise the closest muscles take them.
  let inserted = 0;
  for (const u of unfilled) {
    const { item, name } = u;
    const gap = (outcome: GapEvent['outcome']) => gaps.push({ role: item.role, pattern: item.pattern, target: item.targets[0]!, reason: u.reason, outcome });
    if (item.role === 'warmup' || item.role === 'conditioning') {
      gap('lost');
      continue;
    }
    let host = closestHost(items, item, input.catalog, input.ctx.setting, true);
    if (!host) {
      const inUse = new Set([...(input.ctx.exclude ?? []), ...items.map((i) => i.exerciseId)]);
      const alt = lighterStandIn(item, u.substitutedFrom ? input.catalog.get(u.substitutedFrom) : undefined, { ...input.ctx, exclude: inUse }, input.catalog);
      if (alt) {
        items.splice(u.at + inserted, 0, make(item, alt, u.substitutedFrom, true));
        inserted++;
        explanation.push(`${alt.name} stands in for ${name}: nothing here can load that movement, so the same muscles get lighter work.`);
        const i = dropped.findIndex((x) => x.key === item.key);
        if (i >= 0) dropped.splice(i, 1);
        gap('stand_in');
        continue;
      }
      host = closestHost(items, item, input.catalog, input.ctx.setting, false);
    }
    if (!host) {
      gap('lost');
      continue;
    }
    const exercise = input.catalog.get(host.exerciseId)!;
    const add = Math.min(prescriptionFor(item, input.week, input.program.lighterWeek, readiness).sets, MAX_SETS_PER_EXERCISE - host.sets);
    gap(add > 0 ? 'moved' : 'lost');
    if (add <= 0) continue;
    host.sets += add;
    host.estimatedSeconds = itemSeconds(exercise, { sets: host.sets, repsMin: host.repsMin, repsMax: host.repsMax, durationSeconds: host.durationSeconds, restSeconds: host.restSeconds });
    host.notes.push(`${add === 1 ? 'One extra set' : `${add} extra sets`} here in place of ${name}.`);
    const d = dropped.find((x) => x.key === item.key);
    if (d) d.reason = `Sets moved to ${host.name}`;
  }

  const hasWarmup = items.some((i) => i.role === 'warmup');
  const total = () => items.reduce((s, i) => s + i.estimatedSeconds, 0) + (hasWarmup ? 0 : GENERIC_WARMUP_SECONDS);
  let fitsCap = true;
  if (input.minutesCap !== null) {
    const cap = input.minutesCap * 60;
    // 1) drop whole items, lowest priority first (later items first within a priority); never anchors.
    while (total() > cap) {
      const candidates = items
        .map((it, idx) => ({ it, idx }))
        .filter(({ it }) => it.role !== 'anchor')
        .sort((a, b) => ROLE_PRIORITY[b.it.role] - ROLE_PRIORITY[a.it.role] || b.idx - a.idx);
      const victim = candidates[0];
      if (!victim || items.length <= 2) break;
      items.splice(victim.idx, 1);
      dropped.push({ key: victim.it.key, name: victim.it.name, reason: 'Dropped to fit your time' });
    }
    // 2) trim sets (never below 2 for anchors, 1 otherwise), lowest priority first.
    let guard = 50;
    while (total() > cap && guard-- > 0) {
      const trimmable = items
        .filter((it) => it.sets > (it.role === 'anchor' ? 2 : 1))
        .sort((a, b) => ROLE_PRIORITY[b.role] - ROLE_PRIORITY[a.role]);
      const t = trimmable[0];
      if (!t) break;
      const perSet = Math.round((t.estimatedSeconds - 45) / t.sets);
      t.sets -= 1;
      t.estimatedSeconds -= perSet;
      if (!t.notes.includes('Shortened: one set fewer.')) t.notes.push('Shortened: one set fewer.');
    }
    fitsCap = total() <= cap;
    if (dropped.some((d) => d.reason === 'Dropped to fit your time')) {
      explanation.push(`Shortened to about ${input.minutesCap} min: main lifts kept, lower-priority work dropped.`);
    }
    if (!fitsCap) explanation.push(`The shortest sound version is about ${Math.ceil(total() / 60)} min.`);
  }

  if (readiness === 'lighter') explanation.unshift('Lighter session: one set fewer, stop further from failure.');

  for (const r of input.ctx.restrictions) {
    const note = r.status === 'active' ? RESTRICTION_RULES[r.code].sessionNote : undefined;
    if (note && !explanation.includes(note)) explanation.push(note);
  }

  return {
    slotCode: slot.slotCode,
    title: slot.title,
    items,
    dropped,
    gaps,
    explanation,
    estimatedMinutes: Math.max(5, Math.round(total() / 60)),
    fitsCap,
  };
}

const LB = 2.20462;
const fmtKgText = (n: number) => (Number.isInteger(n) ? `${n} kg` : `${n.toFixed(1).replace(/\.0$/, '')} kg`);

/**
 * Pounds come in 5 lb steps (dumbbells, and 2.5 lb plates a side). A kg step converted to
 * pounds (2.5 kg is 5.5 lb) would suggest weights that do not exist, so the suggestion is
 * rounded to 5 lb, keeping its direction from last time (final audit 6).
 */
export function snapToPounds(kg: number, lastKg: number | null): number {
  const lb = kg * LB;
  let out = Math.max(5, Math.round(lb / 5) * 5);
  if (lastKg !== null) {
    const lastLb = Math.max(5, Math.round((lastKg * LB) / 5) * 5);
    if (kg > lastKg && out <= lastLb) out = lastLb + 5;
    if (kg < lastKg && out >= lastLb) out = Math.max(5, lastLb - 5);
  }
  return Math.round((out / LB) * 1000) / 1000;
}

