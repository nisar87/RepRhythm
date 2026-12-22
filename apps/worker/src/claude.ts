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
import { GUIDANCE_IDS, GUIDANCE_VERSION, TRAINING_GUIDANCE, isEligible, mainTargetsOf, type CatalogView, type PlanningContext } from '@reprhythm/planning';
import type { Env } from './env.js';

export const PROMPT_VERSION = 'program-v5';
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
  /** Fat-loss cardio dose (minutes, impact); null when fat loss is not a goal. */
  cardio: { minutesPerSession: number; minMinutesPerSession: number; lowImpactOnly: boolean } | null;
  reasonCode: ProgramBody['reasonCode'];
  /** Compact evidence: per anchor exercise name → recent top sets; adherence. */
  trainingSummary: Record<string, unknown> | null;
  /** Reviewed template structure the model may adapt. */
  templateSuggestion: ProgramBody;
  gymCtx: PlanningContext | null;
  homeCtx: PlanningContext | null;
  catalog: CatalogView;
  /** Weekly set targets computed with the app's own counting rule (the gate checks exactly these). */
  doseTargets: unknown;
}

/** Checks a returned block the way the app will; plain-language problems, empty when it passes. */
export type Review = (raw: unknown) => string[];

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
  /** Muscles a set of this exercise counts fully for (prime movers); other targets count half. */
  countsFor: string[];
}

function shortlist(catalog: CatalogView, ctx: PlanningContext | null): ShortItem[] {
  if (!ctx) return [];
  return catalog
    .all()
    .filter((e: Exercise) => isEligible(e, ctx))
    .map((e) => ({ id: e.id, name: e.name, patterns: e.patterns, targets: e.primaryTargets, roles: e.roles, level: e.level, mode: e.execution.mode, load: e.load.type, equipment: e.equipment, countsFor: mainTargetsOf(e) }));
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
          required: ['change', 'why', 'evidence', 'targets', 'exerciseIds'],
          properties: {
            change: { type: 'string' },
            why: { type: 'string' },
            evidence: { type: 'array', items: { type: 'string', enum: GUIDANCE_IDS } },
            targets: { type: 'array', items: { type: 'string', enum: [...TARGETS] } },
            exerciseIds: { type: 'array', items: { type: 'string' } },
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
- Focus areas are priorities (only the first three count). doseTargets gives, per priority area, the minimum direct weekly sets and per muscle the minimum sessions, computed with the app's counting rule: a set counts as direct for a muscle (and its area) only when the muscle is in the exercise's countsFor list. Meet every minimum, spread priority work over 2+ sessions, and stay within the session time; the reviewed template already meets them, so when unsure keep its dose.
- Dose: train each major muscle group (chest, back, quads, hamstrings, glutes, shoulders, arms) at least twice a week when the schedule allows; about 10+ hard sets per muscle per week for muscle gain, counting a set fully only for its prime mover and half for assisting muscles; keep every muscle under ~22 weekly sets.
- Main lifts: 6–10 reps (5–8 for strength), 2–3 min rest. Accessories: 10–15 reps, 60–90 s rest. rirTarget 1–3 (beginners 2–3); training to failure is not needed.
- When the person's goals include fat loss, keep the strength work and add conditioning rather than replacing lifting. person.cardio gives the dose: end each slot with one timed conditioning item (role and pattern "conditioning", sets 1) of minutesPerSession minutes (durationSeconds = minutes × 60). If the session time is short, shorten it to no less than minMinutesPerSession before cutting lifting; drop it only if even that does not fit. When lowImpactOnly is true, use only walking, bike or elliptical options.
- At home, a band row may fill a vertical pull and a primary-level exercise may fill an anchor slot when nothing heavier fits the kit.
- blockWeeks 4–6 with lighterWeek = the last week (or null when not needed).
- Do not give medical advice or diagnoses. Restriction codes are already enforced by the shortlist; do not add intensity rules for them.
- Follow the reviewed training guidance in the request (rule ids G-…). It is the evidence base; do not rely on other claims.
- summary: one plain-language sentence (≤ 200 chars) the person will read, explaining the block.
- rationale: 2–6 entries, one per MEANINGFUL difference from reviewedTemplate (exercise choice, split, weekly sets per muscle, rep range, rest, effort, block length). change is a short headline ≤ 80 chars (e.g. "Split squat instead of Bulgarian split squat", "More biceps work, spread over the week"); why ≤ 220 chars, two short sentences at most, says why it fits this person (goals, priorities, schedule, equipment, history); evidence lists 1–3 guidance rule ids; targets lists the 1–3 muscles the entry is about; exerciseIds lists up to 3 exercise ids from your block that it names. Write no numbers in change or why (no set, session, day, rep or week counts, in digits or words): the app shows those numbers from the saved plan next to your text. Plain words, no medical advice. If you keep the template unchanged, say so in one entry.
- Item keys: "<slotCode>.<n>".`;

export interface ComposeResult {
  raw: unknown;
  model: string;
  inputTokens: number;
  outputTokens: number;
  allowlist: Set<string>;
}

/**
 * Called before each paid call with its 1-based number. The first call is
 * already budgeted by the caller; returning false before a repair turn stops
 * and keeps the first answer (which then fails the app's checks as it is).
 */
export type BeforeCall = (call: number) => Promise<boolean>;

/**
 * The exact brief the plan designer gets: system prompt, request, output schema and the
 * exercise allowlist. Also used offline to build the reviewed plan library (D-42), so a
 * library answer faces the same brief and the same checks as a live one.
 */
export function composeRequest(input: ComposeInput): { system: string; request: Record<string, unknown>; schema: Record<string, unknown>; allowlist: Set<string> } {
  const gym = shortlist(input.catalog, input.gymCtx);
  const home = shortlist(input.catalog, input.homeCtx);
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
      cardio: input.cardio,
    },
    equipment: { gym: input.gymCtx ? [...input.gymCtx.inventory].sort() : null, home: input.homeCtx ? [...input.homeCtx.inventory].sort() : null },
    trainingGuidance: { version: GUIDANCE_VERSION, rules: TRAINING_GUIDANCE },
    reason: input.reasonCode,
    trainingSummary: input.trainingSummary,
    reviewedTemplate: input.templateSuggestion,
    doseTargets: input.doseTargets,
    gymShortlist: gym,
    homeShortlist: home,
  };
  return { system: SYSTEM, request, schema: programSchema(gym.map((g) => g.id), home.map((h) => h.id)), allowlist: new Set([...gym, ...home].map((x) => x.id)) };
}

export async function composeWithClaude(env: Env, input: ComposeInput, review?: Review, onAllowlist?: (ids: Set<string>) => void, beforeCall?: BeforeCall): Promise<ComposeResult & { attempts: number; firstIssues: string[] }> {
  if (!env.ANTHROPIC_API_KEY) throw new Error('claude_unconfigured');
  const { system, request, schema, allowlist } = composeRequest(input);
  const modelId = env.CLAUDE_MODEL || DEFAULT_MODEL;
  // No SDK retries: a call that timed out may still have been billed, so it is never replayed silently.
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: 170_000 });
  onAllowlist?.(allowlist);
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [{ role: 'user', content: JSON.stringify(request) }];
  let raw: unknown = null;
  let model = '';
  let inTok = 0;
  let outTok = 0;
  let firstIssues: string[] = [];
  let attempts = 0;
  // One design, plus at most one repair turn when the app's checks find problems.
  for (attempts = 1; attempts <= 2; attempts++) {
    if (beforeCall && !(await beforeCall(attempts))) {
      attempts--;
      break;
    }
    const message = await client.beta.messages
      .stream({
        model: modelId,
        max_tokens: 32000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'high', format: { type: 'json_schema', schema } },
        system,
        messages,
      })
      .finalMessage();
    model = message.model;
    inTok += message.usage.input_tokens;
    outTok += message.usage.output_tokens;
    if (message.stop_reason === 'refusal') throw new Error('claude_refusal');
    if (message.stop_reason === 'max_tokens') throw new Error('claude_truncated');
    const text = message.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') throw new Error('claude_no_text');
    try {
      raw = JSON.parse(text.text);
    } catch {
      throw new Error('claude_bad_json');
    }
    const issues = review ? review(raw) : [];
    if (attempts === 1) firstIssues = issues;
    if (!issues.length || attempts === 2) break;
    messages.push({ role: 'assistant', content: message.content as Anthropic.Beta.Messages.BetaContentBlockParam[] });
    messages.push({ role: 'user', content: `The app's checks found these problems. Return the whole corrected block (same schema), changing only what is needed, and update the rationale:\n- ${issues.join('\n- ')}` });
  }
  return {
    raw,
    model,
    attempts,
    firstIssues,
    inputTokens: inTok,
    outputTokens: outTok,
    allowlist,
  };
}
