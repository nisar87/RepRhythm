/**
 * Multi-week program (v0.2 §6–7). Claude (or a reviewed template) produces
 * ProgramDraft; the server validates it semantically and stores a Program.
 */
import { z } from 'zod';
import { EffortCode, MovementPattern, ProgressionRuleId, Role, Target } from './taxonomy.js';
import { ExerciseId } from './catalog.js';
import { LocalDate } from './profile.js';

export const SlotCode = z.string().regex(/^[A-Z][A-Z0-9_]{1,23}$/);

export const ProgramItem = z
  .object({
    /** Stable within the program, e.g. "LOWER_A.1". Assigned by the server. */
    key: z.string().min(1).max(40),
    role: Role,
    pattern: MovementPattern,
    targets: z.array(Target).min(1).max(3),
    gymExerciseId: ExerciseId.nullable(),
    homeExerciseId: ExerciseId.nullable(),
    sets: z.number().int().min(1).max(6),
    repsMin: z.number().int().min(1).max(30).nullable(),
    repsMax: z.number().int().min(1).max(40).nullable(),
    durationSeconds: z.number().int().min(10).max(1800).nullable(),
    effort: EffortCode,
    /** Target reps in reserve; null where not meaningful. Bounds pending review. */
    rirTarget: z.number().int().min(0).max(5).nullable(),
    restSeconds: z.number().int().min(15).max(300),
    progressionRuleId: ProgressionRuleId,
  })
  .superRefine((item, ctx) => {
    const timed = item.durationSeconds !== null;
    if (timed && (item.repsMin !== null || item.repsMax !== null)) {
      ctx.addIssue({ code: 'custom', message: 'timed item must have null reps' });
    }
    if (!timed && (item.repsMin === null || item.repsMax === null)) {
      ctx.addIssue({ code: 'custom', message: 'rep item needs repsMin and repsMax' });
    }
    if (item.repsMin !== null && item.repsMax !== null && item.repsMin > item.repsMax) {
      ctx.addIssue({ code: 'custom', message: 'repsMin > repsMax' });
    }
    if (item.gymExerciseId === null && item.homeExerciseId === null) {
      ctx.addIssue({ code: 'custom', message: 'item needs at least one venue exercise' });
    }
  });
export type ProgramItem = z.infer<typeof ProgramItem>;

export const ProgramSlot = z.object({
  slotCode: SlotCode,
  title: z.string().min(2).max(40),
  focus: z.enum(['full_body', 'upper', 'lower', 'push', 'pull', 'legs', 'glutes_lower', 'conditioning']),
  items: z.array(ProgramItem).min(2).max(10),
  /** Template movements nothing in this kit could fill under the user's limits (shown, never silent). */
  omitted: z.array(z.object({ pattern: MovementPattern, role: Role })).max(12).optional(),
});
export type ProgramSlot = z.infer<typeof ProgramSlot>;

export const REASON_CODES = [
  'initial_block',
  'block_renewal',
  'goal_change',
  'frequency_change',
  'restriction_change',
  'equipment_change',
  'user_request',
  'template_fallback',
] as const;
export const ReasonCode = z.enum(REASON_CODES);
export type ReasonCode = z.infer<typeof ReasonCode>;

export const ProgramBody = z.object({
  schemaVersion: z.literal(2),
  blockWeeks: z.number().int().min(4).max(6),
  /** 1-based week of the block that is lighter; null = none. */
  lighterWeek: z.number().int().min(1).max(6).nullable(),
  slots: z.array(ProgramSlot).min(1).max(7),
  reasonCode: ReasonCode,
  /** One-sentence plain-language rationale shown to the user. */
  summary: z.string().max(240),
  /** Claude-designed blocks only: meaningful differences from the reviewed template, each tied to guidance rule ids. */
  rationale: z.array(z.object({ change: z.string().max(240), why: z.string().max(360), evidence: z.array(z.string()).max(4), targets: z.array(Target).max(3).optional(), exerciseIds: z.array(z.string().max(80)).max(3).optional() })).max(8).optional(),
  /** Version of the reviewed training guidance the block was designed with. */
  guidanceVersion: z.string().optional(),
});
export type ProgramBody = z.infer<typeof ProgramBody>;

export const Program = z.object({
  id: z.string(),
  revision: z.number().int().positive(),
  status: z.enum(['active', 'superseded']),
  source: z.enum(['claude', 'template', 'renewal', 'library']),
  templateId: z.string().nullable(),
  model: z.string().nullable(),
  promptVersion: z.string().nullable(),
  catalogRelease: z.string(),
  policyVersion: z.string(),
  inputSignature: z.string(),
  startDate: LocalDate,
  body: ProgramBody,
  createdAt: z.string(),
});
export type Program = z.infer<typeof Program>;
