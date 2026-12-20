/**
 * Claude program composer (v0.2 §7). Called only for the first program, a
 * block renewal that adds value, or a major change the rules cannot absorb.
 *
 * Privacy: sends no name, number, dates, notes or measurements — only goal,
 * experience bucket, schedule shape, restriction CODES, a compact training
 * summary and the eligible exercise shortlist.
 */
import Anthropic from '@anthropic-ai/sdk';
import { MOVEMENT_PATTERNS, ROLES, TARGETS, PROGRESSION_RULES, EFFORT_CODES, REASON_CODES, type Exercise, type ProgramBody } from '@reprhythm/contracts';
import { GUIDANCE_IDS, GUIDANCE_VERSION, TRAINING_GUIDANCE, isEligible, type CatalogView, type PlanningContext } from '@reprhythm/planning';
import type { Env } from './env.js';

export const PROMPT_VERSION = 'program-v4';
export const DEFAULT_MODEL = 'claude-opus-5-5';

export interface ComposeInput {
  goals: string[];
  primaryGoal: string;
  focusAreas: string[];
  experience: string;
  yearsTrained: number | null;
  daysPerWeek: number;
  sessionMinutes: number;
  defaultSetting: 'gym' | 'home';
  restrictionCodes: string[];
  reasonCode: ProgramBody['reasonCode'];
  /** Compact evidence: per anchor exercise name → recent top sets; adherence. */
  trainingSummary: Record<string, unknown> | null;
  /** Reviewed template structure the model may adapt. */
  templateSuggestion: ProgramBody;
  gymCtx: PlanningContext | null;
  homeCtx: PlanningContext | null;
  catalog: CatalogView;
}

interface ShortItem {
  id: string;
  name: string;
  patterns: string[];
  targets: string[];
  roles: string[];
  level: string;
  mode: string;
  load: string;
  equipment: string[][];
}

function shortlist(catalog: CatalogView, ctx: PlanningContext | null): ShortItem[] {
  if (!ctx) return [];
  return catalog
    .all()
    .filter((e: Exercise) => isEligible(e, ctx))
    .map((e) => ({ id: e.id, name: e.name, patterns: e.patterns, targets: e.primaryTargets, roles: e.roles, level: e.level, mode: e.execution.mode, load: e.load.type, equipment: e.equipment }));
}

const nullableEnum = (values: string[]) => (values.length ? { anyOf: [{ type: 'string', enum: values }, { type: 'null' }] } : { type: 'null' });
const nullableInt = { anyOf: [{ type: 'integer' }, { type: 'null' }] };

function programSchema(gymIds: string[], homeIds: string[]) {
  const item = {
    type: 'object',
    additionalProperties: false,
    required: ['key', 'role', 'pattern', 'targets', 'gymExerciseId', 'homeExerciseId', 'sets', 'repsMin', 'repsMax', 'durationSeconds', 'effort', 'rirTarget', 'restSeconds', 'progressionRuleId'],
    properties: {
      key: { type: 'string' },
      role: { type: 'string', enum: [...ROLES] },
      pattern: { type: 'string', enum: [...MOVEMENT_PATTERNS] },
      targets: { type: 'array', items: { type: 'string', enum: [...TARGETS] } },
      gymExerciseId: nullableEnum(gymIds),
      homeExerciseId: nullableEnum(homeIds),
      sets: { type: 'integer' },
      repsMin: nullableInt,
      repsMax: nullableInt,
      durationSeconds: nullableInt,
      effort: { type: 'string', enum: [...EFFORT_CODES] },
      rirTarget: nullableInt,
      restSeconds: { type: 'integer' },
      progressionRuleId: { type: 'string', enum: [...PROGRESSION_RULES] },
    },
  };
  return {
    type: 'object',
    additionalProperties: false,
    required: ['schemaVersion', 'blockWeeks', 'lighterWeek', 'slots', 'reasonCode', 'summary', 'rationale'],
    properties: {
      rationale: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['change', 'why', 'evidence'],
          properties: {
            change: { type: 'string' },
            why: { type: 'string' },
            evidence: { type: 'array', items: { type: 'string', enum: GUIDANCE_IDS } },
          },
        },
      },
      schemaVersion: { type: 'integer', enum: [2] },
      blockWeeks: { type: 'integer' },
      lighterWeek: nullableInt,
      reasonCode: { type: 'string', enum: [...REASON_CODES] },
      summary: { type: 'string' },
      slots: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['slotCode', 'title', 'focus', 'items'],
          properties: {
            slotCode: { type: 'string' },
            title: { type: 'string' },
            focus: { type: 'string', enum: ['full_body', 'upper', 'lower', 'push', 'pull', 'legs', 'glutes_lower', 'conditioning'] },
            items: { type: 'array', items: item },
          },
        },
      },
    },
  };
}

const SYSTEM = `You design resistance-training programs for RepRhythm, a workout app for adults.
Return ONE multi-week training block as JSON matching the schema.

Rules:
- Use ONLY exercise ids from the provided gym/home shortlists. Every id is already filtered for the person's equipment, restrictions and dislikes; never invent ids.
- Each item names a movement pattern and role; the chosen exercise must list that pattern and role.
- Give each item a gym exercise and, when a home setting exists, a home exercise with the same training intent (null only if no suitable option is listed).
- Order slots so the weekly sequence balances muscle groups; the app maps slots onto the person's weekdays and moves a missed slot to the next training day.
- Keep 1–2 anchor lifts per slot stable for the whole block so progress can be measured. Vary accessories only within the block's purpose.
- Fit each slot in the session time including warm-up and rest (~45 s transitions).
- Rep items: integer repsMin ≤ repsMax and durationSeconds null. Timed items: durationSeconds set and reps null.
- Respect the reviewed template's set/rep/rest style for this experience level; adapt structure and exercise choice to the goals, focus areas and training history.
- Focus areas are priorities: give each about 50% more direct weekly sets than a balanced week, spread over at least 2 sessions. Every other major muscle keeps at least its balanced weekly sets and twice-weekly frequency. The template suggestion already does this; keep its dose unless history says otherwise.
- Dose: train each major muscle group (chest, back, quads, hamstrings, glutes, shoulders, arms) at least twice a week when the schedule allows; about 10+ hard sets per muscle per week for muscle gain, counting a set fully only for its prime mover and half for assisting muscles; keep every muscle under ~22 weekly sets.
- Main lifts: 6–10 reps (5–8 for strength), 2–3 min rest. Accessories: 10–15 reps, 60–90 s rest. rirTarget 1–3 (beginners 2–3); training to failure is not needed.
- When the person's goals include fat loss, keep the strength work and add conditioning rather than replacing lifting.
- At home, a band row may fill a vertical pull and a primary-level exercise may fill an anchor slot when nothing heavier fits the kit.
- blockWeeks 4–6 with lighterWeek = the last week (or null when not needed).
- Do not give medical advice or diagnoses. Restriction codes are already enforced by the shortlist; do not add intensity rules for them.
- Follow the reviewed training guidance in the request (rule ids G-…). It is the evidence base; do not rely on other claims.
- summary: one plain-language sentence (≤ 200 chars) the person will read, explaining the block.
- rationale: 2–6 entries, one per MEANINGFUL difference from reviewedTemplate (exercise choice, split, weekly sets per muscle, rep range, rest, effort, block length). change ≤ 200 chars says what differs; why ≤ 300 chars says why it fits this person (goals, priorities, schedule, equipment, history); evidence lists 1–3 guidance rule ids. Plain words, no medical advice. If you keep the template unchanged, say so in one entry.
- Item keys: "<slotCode>.<n>".`;

export interface ComposeResult {
  raw: unknown;
  model: string;
  inputTokens: number;
  outputTokens: number;
  allowlist: Set<string>;
}

export async function composeWithClaude(env: Env, input: ComposeInput): Promise<ComposeResult> {
  if (!env.ANTHROPIC_API_KEY) throw new Error('claude_unconfigured');
  const gym = shortlist(input.catalog, input.gymCtx);
  const home = shortlist(input.catalog, input.homeCtx);
  const model = env.CLAUDE_MODEL || DEFAULT_MODEL;
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 170_000 });
  const request = {
    person: {
      goals: input.goals,
      primaryGoal: input.primaryGoal,
      focusAreas: input.focusAreas,
      experience: input.experience,
      yearsTrained: input.yearsTrained,
      daysPerWeek: input.daysPerWeek,
      sessionMinutes: input.sessionMinutes,
      usualSetting: input.defaultSetting,
      restrictionCodes: input.restrictionCodes,
    },
    equipment: { gym: input.gymCtx ? [...input.gymCtx.inventory].sort() : null, home: input.homeCtx ? [...input.homeCtx.inventory].sort() : null },
    trainingGuidance: { version: GUIDANCE_VERSION, rules: TRAINING_GUIDANCE },
    reason: input.reasonCode,
    trainingSummary: input.trainingSummary,
    reviewedTemplate: input.templateSuggestion,
    gymShortlist: gym,
    homeShortlist: home,
  };
  const stream = client.beta.messages.stream({
    model,
    max_tokens: 32000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: {
      effort: 'high',
      format: { type: 'json_schema', schema: programSchema(gym.map((g) => g.id), home.map((h) => h.id)) },
    },
    system: SYSTEM,
    messages: [{ role: 'user', content: JSON.stringify(request) }],
  });
  const message = await stream.finalMessage();
  if (message.stop_reason === 'refusal') throw new Error('claude_refusal');
  if (message.stop_reason === 'max_tokens') throw new Error('claude_truncated');
  const text = message.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new Error('claude_no_text');
  let raw: unknown;
  try {
    raw = JSON.parse(text.text);
  } catch {
    throw new Error('claude_bad_json');
  }
  return {
    raw,
    model: message.model,
    inputTokens: message.usage.input_tokens,
    outputTokens: message.usage.output_tokens,
    allowlist: new Set([...gym, ...home].map((x) => x.id)),
  };
}
