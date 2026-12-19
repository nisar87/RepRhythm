import {
  equipmentSatisfied,
  isPrescribable,
  type Exercise,
  type HiddenExercise,
  type Restriction,
  type Role,
  type Setting,
  type Target,
} from '@reprhythm/contracts';
import { RESTRICTION_RULES } from './policy.js';

export interface PlanningContext {
  setting: Setting;
  /** Equipment available in this setting today (override already applied). */
  inventory: ReadonlySet<string>;
  restrictions: readonly Restriction[];
  hidden: readonly HiddenExercise[];
  /** Exercises excluded for this specific decision (e.g. already swapped away). */
  exclude?: ReadonlySet<string>;
  /**
   * STAGING ONLY: treat unreviewed drafts as usable so the owner can test the
   * workout flow before review finishes. Never enabled in the pilot.
   */
  allowUnreviewed?: boolean;
}

export type IneligibleReason =
  | 'not_prescribable'
  | 'wrong_setting'
  | 'missing_equipment'
  | 'hidden'
  | 'pain_blocked'
  | 'restriction_blocked'
  | 'unreviewed_for_restriction'
  | 'excluded';

export function ineligibility(e: Exercise, ctx: PlanningContext): IneligibleReason | null {
  if (ctx.allowUnreviewed) {
    if (e.review.status === 'rejected' || e.review.status === 'retired') return 'not_prescribable';
  } else if (!isPrescribable(e)) return 'not_prescribable';
  if (!e.settings.includes(ctx.setting)) return 'wrong_setting';
  if (!equipmentSatisfied(e.equipment, ctx.inventory)) return 'missing_equipment';
  if (ctx.exclude?.has(e.id)) return 'excluded';
  if (ctx.hidden.some((h) => h.exerciseId === e.id)) return 'hidden';
  for (const r of ctx.restrictions) {
    if (r.status !== 'active') continue;
    if (r.exerciseId === e.id) return 'pain_blocked';
    if (r.similarityGroup && r.similarityGroup === e.similarityGroup) return 'pain_blocked';
    const rule = RESTRICTION_RULES[r.code];
    if (rule.blocks.some((t) => e.demandTags.includes(t))) return 'restriction_blocked';
    if (rule.requiresReviewedTags && rule.blocks.length > 0 && !e.demandTagsReviewed) return 'unreviewed_for_restriction';
  }
  return null;
}

export function isEligible(e: Exercise, ctx: PlanningContext): boolean {
  return ineligibility(e, ctx) === null;
}

export interface CatalogView {
  get(id: string): Exercise | undefined;
  all(): readonly Exercise[];
}

export function catalogView(exercises: readonly Exercise[]): CatalogView {
  const map = new Map(exercises.map((e) => [e.id, e]));
  return { get: (id) => map.get(id), all: () => exercises };
}

export interface SubstituteQuery {
  /** The exercise being replaced (may itself be ineligible). */
  from: Exercise;
  role: Role;
  ctx: PlanningContext;
  catalog: CatalogView;
  /** Max results. */
  limit?: number;
}

/**
 * Reviewed substitution order (PLN-05): directed edges first, then same
 * movement pattern with overlapping primary targets and a compatible role.
 * Never returns members of a pain-blocked similarity group.
 */
export function findSubstitutes(q: SubstituteQuery): Exercise[] {
  const { from, role, ctx, catalog } = q;
  const limit = q.limit ?? 5;
  const exclude = new Set(ctx.exclude ?? []);
  exclude.add(from.id);
  const c: PlanningContext = { ...ctx, exclude };
  const out: Exercise[] = [];
  const push = (e: Exercise | undefined) => {
    if (!e || out.some((o) => o.id === e.id) || !isEligible(e, c)) return;
    out.push(e);
  };
  for (const edge of from.substitutions) {
    if (edge.settings && !edge.settings.includes(ctx.setting)) continue;
    if (edge.roles && !edge.roles.includes(role)) continue;
    push(catalog.get(edge.to));
  }
  const scored = catalog
    .all()
    .filter((e) => e.roles.includes(role) && e.patterns.some((p) => from.patterns.includes(p)))
    .map((e) => {
      const overlap = e.primaryTargets.filter((t) => from.primaryTargets.includes(t)).length;
      const samePattern = e.patterns[0] === from.patterns[0] ? 1 : 0;
      const sameLevel = e.level === from.level ? 0.5 : 0;
      return { e, score: overlap * 2 + samePattern + sameLevel };
    })
    .filter((s) => s.score >= 2)
    .sort((a, b) => b.score - a.score || a.e.id.localeCompare(b.e.id));
  for (const s of scored) push(s.e);
  return out.slice(0, limit);
}

/** Accessory sharing a target with a main lift that can't be done here, e.g. prone raises for rows at home without bands. */
export function lighterStandIn(item: { role: Role; targets: readonly Target[] }, original: Exercise | undefined, ctx: PlanningContext, catalog: CatalogView): Exercise | null {
  if (item.role === 'warmup' || item.role === 'conditioning') return null;
  const targets = new Set<string>([...item.targets, ...(original?.primaryTargets ?? [])]);
  // It must train the movement's main muscle; curls are no stand-in for a pulldown.
  const main = new Set<string>([item.targets[0], original?.primaryTargets[0]].filter((t): t is Target => !!t));
  const best = catalog
    .all()
    .filter((e) => e.roles.includes('accessory') && !(ctx.exclude?.has(e.id)) && isEligible(e, ctx))
    .map((e) => ({ e, score: e.primaryTargets.filter((t) => targets.has(t)).length }))
    .filter((x) => x.score > 0 && x.e.primaryTargets.some((t) => main.has(t)))
    .sort((a, b) => b.score - a.score || a.e.id.localeCompare(b.e.id))[0];
  return best?.e ?? null;
}

