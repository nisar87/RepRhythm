import { patternAccepts, roleAccepts } from './templates.js';
/**
 * Semantic validation of a program body (v0.2 §7, B05/B07). Runs on every
 * Claude result and every template result before activation.
 */
import { ProgramBody, isPrescribable, type ProgramBody as ProgramBodyT } from '@reprhythm/contracts';
import { ineligibility, type CatalogView, type PlanningContext } from './eligibility.js';
import { itemSeconds } from './duration.js';
import { GENERIC_WARMUP_SECONDS } from './duration.js';

export interface ValidationContext {
  catalog: CatalogView;
  gymCtx: PlanningContext | null;
  homeCtx: PlanningContext | null;
  sessionMinutes: number;
  /** Exercise ids allowed in this request (the shortlist sent to Claude). */
  allowlist?: ReadonlySet<string>;
}

export interface ValidationIssue {
  code: string;
  path: string;
  message: string;
}

const MAX_SETS_PER_SLOT = 28;

export function validateProgram(raw: unknown, v: ValidationContext): { ok: true; body: ProgramBodyT } | { ok: false; issues: ValidationIssue[] } {
  const parsed = ProgramBody.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.slice(0, 20).map((i) => ({ code: 'schema', path: i.path.join('.'), message: i.message })),
    };
  }
  const body = parsed.data;
  const issues: ValidationIssue[] = [];
  const add = (code: string, path: string, message: string) => issues.push({ code, path, message });

  if (body.lighterWeek !== null && body.lighterWeek > body.blockWeeks) add('lighter_week', 'lighterWeek', 'lighter week outside block');
  const slotCodes = new Set<string>();
  body.slots.forEach((slot, si) => {
    if (slotCodes.has(slot.slotCode)) add('duplicate_slot', `slots.${si}`, `duplicate slot ${slot.slotCode}`);
    slotCodes.add(slot.slotCode);
    if (!slot.items.some((i) => i.role === 'anchor' || i.role === 'primary')) add('no_main_lift', `slots.${si}`, 'slot has no anchor/primary item');
    const keys = new Set<string>();
    const ids = { gym: new Set<string>(), home: new Set<string>() };
    let totalSets = 0;
    let gymSeconds = 0;
    let homeSeconds = 0;
    slot.items.forEach((item, ii) => {
      const path = `slots.${si}.items.${ii}`;
      if (keys.has(item.key)) add('duplicate_key', path, `duplicate item key ${item.key}`);
      keys.add(item.key);
      totalSets += item.sets;
      for (const venue of ['gym', 'home'] as const) {
        const id = venue === 'gym' ? item.gymExerciseId : item.homeExerciseId;
        const ctx = venue === 'gym' ? v.gymCtx : v.homeCtx;
        if (!id) continue;
        if (!ctx) {
          add('venue_unavailable', `${path}.${venue}ExerciseId`, `${venue} not configured`);
          continue;
        }
        if (v.allowlist && !v.allowlist.has(id)) add('not_in_allowlist', `${path}.${venue}ExerciseId`, `${id} was not offered`);
        const e = v.catalog.get(id);
        if (!e) {
          add('unknown_exercise', `${path}.${venue}ExerciseId`, `${id} does not exist`);
          continue;
        }
        if (!ctx.allowUnreviewed && !isPrescribable(e)) add('unpublished', `${path}.${venue}ExerciseId`, `${id} is not approved with media`);
        const why = ineligibility(e, ctx);
        if (why) add(why, `${path}.${venue}ExerciseId`, `${id} is ineligible: ${why}`);
        if (!roleAccepts(venue, item.role, e)) add('role_mismatch', `${path}.${venue}ExerciseId`, `${id} is not suited to role ${item.role}`);
        if (!patternAccepts(venue, item.pattern, e)) add('pattern_mismatch', `${path}.${venue}ExerciseId`, `${id} does not train ${item.pattern}`);
        const timed = e.execution.mode === 'timed';
        if (timed !== (item.durationSeconds !== null)) add('mode_mismatch', path, `${id} is ${timed ? 'timed' : 'rep-based'}`);
        if (ids[venue].has(id)) add('duplicate_exercise', path, `${id} appears twice in ${slot.slotCode}`);
        ids[venue].add(id);
        const secs = itemSeconds(e, item);
        if (venue === 'gym') gymSeconds += secs;
        else homeSeconds += secs;
      }
    });
    if (totalSets > MAX_SETS_PER_SLOT) add('volume', `slots.${si}`, `${totalSets} sets exceeds ${MAX_SETS_PER_SLOT}`);
    const limit = v.sessionMinutes * 60 * 1.25 + GENERIC_WARMUP_SECONDS;
    if (gymSeconds > limit || homeSeconds > limit) {
      add('duration', `slots.${si}`, `estimated ${Math.round(Math.max(gymSeconds, homeSeconds) / 60)} min exceeds ${v.sessionMinutes} min`);
    }
  });
  return issues.length ? { ok: false, issues } : { ok: true, body };
}

/**
 * Fixes that never change training intent: when one slot repeats an exercise
 * in the same venue, the later copy loses that venue's id (the builder then
 * uses a compatible substitute or leaves it out there). Items left with no
 * exercise anywhere are dropped. Returns how many fixes were made.
 */
export function repairProgram(body: ProgramBody): { body: ProgramBody; fixes: number } {
  const out = structuredClone(body);
  let fixes = 0;
  for (const slot of out.slots) {
    const seen = { gym: new Set<string>(), home: new Set<string>() };
    for (const item of slot.items) {
      for (const venue of ['gym', 'home'] as const) {
        const key = venue === 'gym' ? 'gymExerciseId' : 'homeExerciseId';
        const id = item[key];
        if (!id) continue;
        if (seen[venue].has(id)) {
          item[key] = null;
          fixes++;
        } else seen[venue].add(id);
      }
    }
    const before = slot.items.length;
    slot.items = slot.items.filter((i) => i.gymExerciseId || i.homeExerciseId);
    fixes += before - slot.items.length;
  }
  return { body: out, fixes };
}
