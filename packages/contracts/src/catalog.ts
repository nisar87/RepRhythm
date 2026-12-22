/**
 * Canonical exercise catalog record (v0.2 §4.2).
 *
 * Lifecycle: imported → draft → checked (second Claude pass) → approved
 * (human) → published in a release. Only `approved` records that carry
 * instructions, demand tags and visuals can be prescribed (CAT-03).
 */
import { z } from 'zod';
import {
  DemandTag,
  EquipmentId,
  Level,
  LoadType,
  MovementPattern,
  Role,
  Setting,
  Target,
} from './taxonomy.js';
import { PoseSet } from './pose.js';

export const ExerciseId = z
  .string()
  .regex(/^[a-z0-9]+(_[a-z0-9]+)*$/, 'snake_case id')
  .min(3)
  .max(80);
export type ExerciseId = z.infer<typeof ExerciseId>;

export const ReviewStatus = z.enum(['imported', 'draft', 'checked', 'approved', 'rejected', 'retired']);
export type ReviewStatus = z.infer<typeof ReviewStatus>;

/** All groups must be satisfied; each group is satisfied by ANY of its items. Empty = bodyweight only. */
export const EquipmentExpression = z.array(z.array(EquipmentId).min(1)).max(6);
export type EquipmentExpression = z.infer<typeof EquipmentExpression>;

export const SubstitutionEdge = z.object({
  to: ExerciseId,
  /** Settings where this substitution applies (default: both). */
  settings: z.array(Setting).optional(),
  /** Roles for which the substitute keeps the training intent. */
  roles: z.array(Role).optional(),
  /** Short reviewer-facing justification. */
  why: z.string().max(160),
});
export type SubstitutionEdge = z.infer<typeof SubstitutionEdge>;

export const AutoCheck = z.object({
  verdict: z.enum(['pass', 'flag']),
  /** 0-1 confidence the record is accurate and safe as written. */
  confidence: z.number().min(0).max(1),
  issues: z.array(z.string().max(240)).max(12),
  model: z.string(),
  promptVersion: z.string(),
  checkedAt: z.string(),
});
export type AutoCheck = z.infer<typeof AutoCheck>;

export const Provenance = z.object({
  source: z.enum(['free_exercise_db', 'claude_draft', 'manual']),
  sourceId: z.string().optional(),
  sourceRevision: z.string().optional(),
  /** License of the TEXT data. Images from sources are never imported. */
  license: z.string(),
  draftedBy: z.string().optional(),
  promptVersion: z.string().optional(),
});

export const Review = z.object({
  status: ReviewStatus,
  autoCheck: AutoCheck.optional(),
  reviewer: z.string().optional(),
  reviewedAt: z.string().optional(),
  notes: z.string().max(500).optional(),
});

export const Exercise = z.object({
  id: ExerciseId,
  version: z.number().int().positive(),
  familyId: z.string().min(2).max(60),
  name: z.string().min(3).max(80),
  aliases: z.array(z.string().max(80)).max(10).default([]),
  description: z.string().max(300).default(''),

  patterns: z.array(MovementPattern).min(1).max(3),
  primaryTargets: z.array(Target).min(1).max(4),
  secondaryTargets: z.array(Target).max(6).default([]),

  equipment: EquipmentExpression,
  settings: z.array(Setting).min(1),
  roles: z.array(Role).min(1),
  level: Level,

  execution: z.object({
    laterality: z.enum(['bilateral', 'unilateral', 'alternating']),
    mode: z.enum(['reps', 'timed']),
    /** Realistic seconds per rep (both sides for alternating). */
    secondsPerRep: z.number().min(1).max(15).default(3),
    /** True when a unilateral set means each side (doubles time). */
    perSide: z.boolean().default(false),
    setupSeconds: z.number().int().min(0).max(300).default(30),
  }),
  load: z.object({
    type: LoadType,
    /** Smallest sensible increment (kg) or band steps. */
    increment: z.number().nonnegative().default(2.5),
  }),

  demandTags: z.array(DemandTag).max(12).default([]),
  /** Demand tags have been checked by a reviewer (unknown ⇒ ineligible where a restriction requires the check). */
  demandTagsReviewed: z.boolean().default(false),
  similarityGroup: z.string().min(2).max(60),
  substitutions: z.array(SubstitutionEdge).max(12).default([]),

  instructions: z.object({
    setup: z.array(z.string().max(200)).min(1).max(4),
    cues: z.array(z.string().max(120)).min(2).max(3),
    mistakes: z.array(z.string().max(160)).max(3).default([]),
  }),
  media: z.object({
    pose: PoseSet.optional(),
    alt: z.object({ start: z.string().max(200), finish: z.string().max(200) }).optional(),
    youtube: z.object({ url: z.string().url().regex(/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//, 'https YouTube links only'), reviewed: z.boolean() }).optional(),
  }),

  provenance: Provenance,
  review: Review,
});
export type Exercise = z.infer<typeof Exercise>;
export type ExerciseInput = z.input<typeof Exercise>;

/** An exercise can appear in automatic plans only if this returns no reasons. */
export function prescribabilityProblems(e: Exercise): string[] {
  const problems: string[] = [];
  if (e.review.status !== 'approved') problems.push(`status_${e.review.status}`);
  if (!e.media.pose) problems.push('missing_visual');
  if (!e.media.alt) problems.push('missing_alt_text');
  if (e.instructions.cues.length < 2) problems.push('missing_cues');
  return problems;
}

export function isPrescribable(e: Exercise): boolean {
  return prescribabilityProblems(e).length === 0;
}

/** True when the inventory satisfies the equipment expression. */
export function equipmentSatisfied(expr: EquipmentExpression, inventory: ReadonlySet<string>): boolean {
  return expr.every((group) => group.some((item) => item === 'bodyweight' || inventory.has(item)));
}
