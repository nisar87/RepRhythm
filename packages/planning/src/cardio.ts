/**
 * Cardio dose for a fat-loss goal (D-35). The amount follows how much fat there is to lose,
 * which the person's own starting-point choice describes; the lifting is never reduced for it.
 *
 * Evidence: ACSM position stand on weight loss (Donnelly et al. 2009, Med Sci Sports Exerc 41:459):
 * 150–250 min a week of moderate activity gives modest loss, more than 250 min clinically
 * significant loss; resistance training keeps lean mass. People carrying extra weight get
 * low-impact options only (walking, bike, elliptical).
 *
 * The body-shape choice itself never leaves the app: Claude only receives the minutes and
 * whether cardio must be low-impact.
 */
import type { Exercise, Goal, ProfileData, ProgramBody, Restriction } from '@reprhythm/contracts';
import type { CatalogView, PlanningContext } from './eligibility.js';
import { RESTRICTION_RULES } from './policy.js';

export type StartingPointChoice = ProfileData['startingPoint'];
export type CardioLevel = 'light' | 'moderate' | 'high';

export interface CardioDose {
  level: CardioLevel;
  /** Steady cardio at the end of each session. */
  minutesPerSession: number;
  /** Shortest cardio worth keeping when session time is tight, before it is dropped. */
  minMinutesPerSession: number;
  /** Weekly moderate-activity aim, cardio and walks together. */
  weeklyTargetMinutes: number;
  lowImpactOnly: boolean;
}

/** Cardio dose for these goals and this starting point; null when fat loss is not a goal. */
export function cardioDose(goals: readonly Goal[], startingPoint: StartingPointChoice | undefined): CardioDose | null {
  if (!goals.includes('fat_loss')) return null;
  switch (startingPoint) {
    case 'extra_weight':
      return { level: 'high', minutesPerSession: 25, minMinutesPerSession: 10, weeklyTargetMinutes: 200, lowImpactOnly: true };
    case 'muscle_some_fat':
    case 'average':
      return { level: 'moderate', minutesPerSession: 20, minMinutesPerSession: 10, weeklyTargetMinutes: 180, lowImpactOnly: false };
    default:
      // Already lean, slim, unsure or unanswered: the earlier 10 minutes, so no answer never adds session work.
      // The weekly aim is the WHO 2020 minimum for every adult (150 min moderate), reached with rest-day walks.
      return { level: 'light', minutesPerSession: 10, minMinutesPerSession: 10, weeklyTargetMinutes: 150, lowImpactOnly: false };
  }
}

export interface RestDayWalks {
  count: number;
  minutes: number;
}

/**
 * Walks on rest days that close the gap between the cardio in the plan and the weekly aim.
 * Brisk walks, at most one per rest day: 30 minutes, or longer (up to 60) when rest days are few; null when the plan already reaches the aim.
 */
export function restDayWalks(dose: CardioDose | null, plannedCardioMinutesPerWeek: number, trainingDays: number): RestDayWalks | null {
  if (!dose) return null;
  const gap = dose.weeklyTargetMinutes - plannedCardioMinutesPerWeek;
  if (gap < 15) return null;
  const restDays = Math.max(0, 7 - trainingDays);
  const wanted = Math.ceil(gap / 30);
  const count = Math.min(restDays, wanted);
  if (count === 0) return null;
  // Too few rest days for 30-minute walks: make each walk longer, up to an hour.
  const minutes = count < wanted ? Math.min(60, Math.ceil(gap / count / 5) * 5) : 30;
  return { count, minutes };
}

/** The same filter as the "No jumping" limit: no jumping or high-impact demand tags, reviewed tags only. */
const LOW_IMPACT_RULE = {
  id: 'cardio_low_impact', code: 'no_jumping', status: 'active', duration: 'ongoing', note: null, clinicianProvided: false,
  exerciseId: null, similarityGroup: null, startedOn: '2000-01-01', resolvedOn: null,
} as unknown as Restriction;

export function lowImpactContext(ctx: PlanningContext): PlanningContext {
  return { ...ctx, restrictions: [...ctx.restrictions, LOW_IMPACT_RULE] };
}

export function isLowImpact(e: Exercise): boolean {
  const rule = RESTRICTION_RULES.no_jumping;
  return e.demandTagsReviewed && !rule.blocks.some((t) => e.demandTags.includes(t));
}

/** Conditioning items in a plan that are not low-impact (ids), for a dose that must be. */
export function impactfulCardio(body: ProgramBody, catalog: CatalogView): string[] {
  const out: string[] = [];
  for (const it of body.slots.flatMap((s) => s.items)) {
    if (it.role !== 'conditioning') continue;
    for (const id of [it.gymExerciseId, it.homeExerciseId]) {
      const e = id ? catalog.get(id) : undefined;
      if (e && !isLowImpact(e)) out.push(e.id);
    }
  }
  return [...new Set(out)];
}
