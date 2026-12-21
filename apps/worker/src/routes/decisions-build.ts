/**
 * Build-time only (D-36): asks Claude for one pre-decided choice, or for an independent
 * review of one. Nothing is stored here; tools/decisions collects the answers, checks
 * them, and ships them in the app as a fixed pack. The live app never calls this.
 *
 * Refused outside staging and tests, and for anyone but an admin. Only catalog data
 * (exercise names, movements, muscles, equipment), restriction codes and the training
 * guidance are sent: never anything about a person.
 */
import Anthropic from '@anthropic-ai/sdk';
import { Hono } from 'hono';
import { z } from 'zod';
import { LOAD_TYPES, EXPERIENCE } from '@reprhythm/contracts';
import { ACTION_LIMITS, ACTION_TEXT, ACTIONS_FOR, CAUTIONS, CAUTION_TEXT, GUIDANCE_IDS, GUIDANCE_VERSION, RANKED_PROFILES, ROLE_CLASSES, SITUATIONS, SITUATION_TEXT, SWAP_PROFILES, SWAP_SETTINGS, TRAINING_GUIDANCE } from '@reprhythm/planning';
import type { AppEnv } from '../env.js';
import { requireAccount, requireRole } from '../auth.js';
import { DEFAULT_MODEL } from '../claude.js';
import { fail, parseBody } from '../util.js';

export const DECISION_PROMPT_VERSION = 'decisions-v4';

const guidance = () => ({ version: GUIDANCE_VERSION, rules: TRAINING_GUIDANCE.map((g) => ({ id: g.id, rule: g.rule, cite: g.cite })) });

const PROFILE_TEXT: Record<(typeof SWAP_PROFILES)[number], string> = {
  none: 'No restriction.',
  pain_injury: 'The person reported pain or an injury doing this exercise, so its close variants are already excluded. Prefer stable, supported, controllable options with a predictable path (machines, cables, supported or seated versions) and moderate loads; avoid options that add balance or impact demands.',
  high_blood_pressure: 'High blood pressure. Prefer options that do not need heavy bracing or breath holding: supported machines, cables, seated or single-limb work; avoid heavy axial loading.',
  avoid_heavy_straining: 'Must avoid heavy straining. Prefer supported machines, cables and single-limb or seated work that is easy to stop short of failure; avoid heavy bracing and breath holding.',
  blood_sugar: 'Blood sugar condition. Prefer steady, controllable options; nothing special about the movement itself beyond the usual.',
  no_jumping: 'No jumping or impact. Prefer low-impact options.',
  no_floor_work: 'Cannot get down to or up from the floor. Prefer standing, seated or bench-supported options.',
};

const SWAP_SYSTEM = `You are an experienced strength coach and exercise scientist building RepRhythm's pre-decided swap table. When someone can't do an exercise today, the app instantly offers the replacements you rank here, so they must be choices a good coach would make, grounded in the guidance provided, not merely "related" exercises.

Rank up to 10 candidates as replacements for FROM, best first:
- Keep the movement pattern and the same prime mover (G-SWAP). An exercise whose main muscle differs is not a replacement: leave it out.
- Prefer a similar range of motion, especially through the stretched position (G-ROM), and a similar resistance profile.
- Machine, cable, supported or band versions of the same movement are fair swaps (G-STABLE, G-BANDS).
- Apply every restriction given (there may be two at once): prefer what they say, and leave out what clearly conflicts with any of them.
- All candidates suit the training place given (gym or home). Equipment varies from person to person and the app later drops what someone doesn't own, so when sound options exist with different equipment (machine, cable, dumbbell, band, bodyweight), include a spread of them rather than several near-identical ones.
- fit: "close" = same movement and muscle, a near like-for-like; "good" = same muscle and pattern with a different implement or stance; "acceptable" = trains the same main muscle but differs noticeably.
- why: one plain sentence, at most 100 characters, saying why it is a good replacement (no medical advice, no exercise IDs).
- evidence: the guidance rule ids that justify it.
Leave out every candidate that would not be a sound replacement. Return fewer than 10, or none, rather than a weak choice.`;

const SWAP_REVIEW_SYSTEM = `You are an independent exercise-science reviewer checking another coach's swap ranking for RepRhythm before it ships in the app. Check each proposed replacement against the guidance, the training place and every restriction given:
- Remove any that trains a different main muscle, uses a clearly different movement, conflicts with any restriction, or is a weak choice compared with the others. Keep a sound spread of equipment.
- Reorder so the closest like-for-like replacements come first.
- Rewrite a reason if it is inaccurate, vague, longer than 100 characters, or gives medical advice.
- Correct the fit labels and evidence ids if needed.
You may not add exercises that are not in the proposal. Return the final list and a short list of the issues you fixed (empty if none).`;

const SWAP_LIMIT_SYSTEM = `You are an exercise-science reviewer adapting RepRhythm's pre-decided swap lists for one restriction. For each FROM exercise you get the replacement list already ranked and independently reviewed for someone with no limits, with each option's exercise data. Adapt each list for the restriction given, grounded in the guidance:
- Remove any option that conflicts with the restriction (check its demands and movement).
- Reorder so the options best suited to this restriction come first (for example stable, supported, machine or seated options when the restriction calls for them), keeping the same main muscle and movement as FROM.
- Adjust fit labels and rewrite a reason where the restriction changes why it is a good choice (one plain sentence, at most 100 characters, no medical advice, no exercise IDs).
- You may not add exercises that are not in that FROM's list.
Return a list for every FROM, in the order given, and a short list of the issues you fixed (empty if none).`;

const PROG_SYSTEM = `You are an experienced strength coach and exercise scientist building RepRhythm's pre-decided progression table. After each session the app looks up your decision for the situation and applies it instantly, so it must be what a good coach would advise, grounded in the guidance provided.

Choose exactly one action from the allowed list for this scenario, with its amount when the action takes one, and write the note the person will see:
- Progress by reps within the range, then the smallest load step once every set reaches the top (G-PROG); adjust to how hard sets feel (G-AUTO); stop most sets 1–3 reps short of failure (G-RIR); step back and rebuild after a stall (G-STALL).
- Consider experience: beginners and people returning after time off progress conservatively and should not chase failure; experienced lifters may need a load step back sooner after a stall.
- When limits are given, they come first: with strain limits keep sets well short of failure and avoid sudden load jumps; with pain prefer holding or easing the load, adding reps or control before load, and remind them to stop if it hurts.
- Main lifts (anchor or primary) are the measured lifts and progress by load; accessories can progress by reps, tempo or range first.
- note: one or two plain, encouraging sentences, at most 140 characters, telling the person what to do next session. No medical advice, no numbers for the new load (the app adds it), no jargon like "RIR" or "1RM".
- evidence: the guidance rule ids that justify the choice.`;

const PROG_REVIEW_SYSTEM = `You are an independent exercise-science reviewer checking another coach's progression decision for RepRhythm before it ships. Check that the action fits the scenario, experience, role, any limits given and the guidance; that the amount is within the allowed values; and that the note is accurate, clear, at most 140 characters, and gives no medical advice. Return the final decision (unchanged if it is sound, corrected if not) and a short list of the issues you fixed (empty if none).`;

const choiceSchema = (ids: string[]) => ({
  type: 'object',
  additionalProperties: false,
  required: ['id', 'fit', 'why', 'evidence'],
  properties: {
    id: { type: 'string', enum: ids },
    fit: { type: 'string', enum: ['close', 'good', 'acceptable'] },
    why: { type: 'string' },
    evidence: { type: 'array', items: { type: 'string', enum: GUIDANCE_IDS } },
  },
});
const decisionSchema = (actions: readonly string[]) => ({
  type: 'object',
  additionalProperties: false,
  required: ['action', 'amount', 'note', 'evidence'],
  properties: {
    action: { type: 'string', enum: actions },
    amount: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    note: { type: 'string' },
    evidence: { type: 'array', items: { type: 'string', enum: GUIDANCE_IDS } },
  },
});
const withIssues = (inner: object): Record<string, unknown> => ({ type: 'object', additionalProperties: false, required: ['result', 'issues'], properties: { result: inner, issues: { type: 'array', items: { type: 'string' } } } });

const Ex = z.object({}).passthrough();
const Effort = z.enum(['low', 'medium', 'high']).default('high');
const Body = z.discriminatedUnion('task', [
  z.object({ task: z.literal('swap_rank'), setting: z.enum(SWAP_SETTINGS), codes: z.array(z.enum(RANKED_PROFILES)).max(2), from: Ex, candidates: z.array(Ex.extend({ id: z.string() })).min(1).max(60) }),
  z.object({ task: z.literal('swap_review'), setting: z.enum(SWAP_SETTINGS), codes: z.array(z.enum(RANKED_PROFILES)).max(2), from: Ex, candidates: z.array(Ex.extend({ id: z.string() })).min(1).max(60), proposal: z.array(z.object({}).passthrough()).max(12) }),
  z.object({
    task: z.literal('swap_limit_batch'),
    setting: z.enum(SWAP_SETTINGS),
    code: z.enum(RANKED_PROFILES),
    items: z.array(z.object({ from: Ex.extend({ id: z.string() }), choices: z.array(z.object({ id: z.string() }).passthrough()).min(1).max(12) })).min(1).max(12),
  }),
  z.object({ task: z.literal('progression'), loadType: z.enum(LOAD_TYPES), situation: z.enum(SITUATIONS), experience: z.enum(EXPERIENCE), role: z.enum(ROLE_CLASSES), caution: z.enum(CAUTIONS).default('none') }),
  z.object({ task: z.literal('progression_review'), loadType: z.enum(LOAD_TYPES), situation: z.enum(SITUATIONS), experience: z.enum(EXPERIENCE), role: z.enum(ROLE_CLASSES), caution: z.enum(CAUTIONS).default('none'), proposal: z.object({}).passthrough() }),
]);

export const decisionBuildRoutes = new Hono<AppEnv>();
decisionBuildRoutes.use('*', requireAccount, requireRole('admin'));

type Ask = z.infer<typeof Body>;

/**
 * The request for one decision. The instructions and the training guidance form the system
 * prompt, marked for caching: they repeat across thousands of build calls.
 */
function messageParams(env: AppEnv['Bindings'], b: Ask, effort: z.infer<typeof Effort>) {
  let system: string;
  let schema: Record<string, unknown>;
  let request: unknown;
  if (b.task === 'swap_limit_batch') {
    const fromIds = b.items.map((i) => i.from.id);
    const ids = [...new Set(b.items.flatMap((i) => i.choices.map((x) => x.id)))];
    system = SWAP_LIMIT_SYSTEM;
    schema = {
      type: 'object',
      additionalProperties: false,
      required: ['lists', 'issues'],
      properties: {
        lists: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['from', 'choices'], properties: { from: { type: 'string', enum: fromIds }, choices: { type: 'array', items: choiceSchema(ids) } } } },
        issues: { type: 'array', items: { type: 'string' } },
      },
    };
    const place = b.setting === 'gym' ? 'gym (machines, cables, free weights)' : 'home (bands, dumbbells or bodyweight, depending on the person)';
    request = { trainingPlace: place, restriction: { code: b.code, meaning: PROFILE_TEXT[b.code] }, items: b.items };
  } else if (b.task === 'swap_rank' || b.task === 'swap_review') {
    const ids = b.candidates.map((x) => x.id);
    const list = { type: 'array', items: choiceSchema(ids) };
    const restrictions = b.codes.length ? b.codes.map((code) => ({ code, meaning: PROFILE_TEXT[code] })) : [{ code: 'none', meaning: PROFILE_TEXT.none }];
    const place = b.setting === 'gym' ? 'gym (machines, cables, free weights)' : 'home (bands, dumbbells or bodyweight, depending on the person)';
    const base = { trainingPlace: place, restrictions, from: b.from, candidates: b.candidates };
    if (b.task === 'swap_rank') {
      system = SWAP_SYSTEM;
      schema = { type: 'object', additionalProperties: false, required: ['choices'], properties: { choices: list } };
      request = base;
    } else {
      system = SWAP_REVIEW_SYSTEM;
      schema = withIssues({ type: 'object', additionalProperties: false, required: ['choices'], properties: { choices: list } });
      request = { ...base, proposal: b.proposal };
    }
  } else {
    const actions = ACTIONS_FOR[b.loadType];
    const scenario = {
      loadType: b.loadType,
      situation: { code: b.situation, meaning: SITUATION_TEXT[b.situation] },
      experience: b.experience,
      role: b.role === 'main' ? 'main lift (anchor or primary)' : 'accessory (secondary or accessory)',
      ...(b.caution === 'none' ? {} : { limits: CAUTION_TEXT[b.caution] }),
      allowedActions: actions.map((a) => ({ action: a, meaning: ACTION_TEXT[a], amounts: ACTION_LIMITS[a] ?? null })),
    };
    if (b.task === 'progression') {
      system = PROG_SYSTEM;
      schema = decisionSchema(actions);
      request = { scenario };
    } else {
      system = PROG_REVIEW_SYSTEM;
      schema = withIssues(decisionSchema(actions));
      request = { scenario, proposal: b.proposal };
    }
  }
  return {
    model: env.CLAUDE_MODEL || DEFAULT_MODEL,
    max_tokens: 16000,
    output_config: { effort, format: { type: 'json_schema' as const, schema } },
    system: [
      { type: 'text' as const, text: system },
      { type: 'text' as const, text: `Training guidance (cite these ids as evidence):\n${JSON.stringify(guidance())}`, cache_control: { type: 'ephemeral' as const } },
    ],
    messages: [{ role: 'user' as const, content: JSON.stringify(request) }],
  };
}

/** The structured answer from a finished message, or the reason there is none. */
function answerOf(m: { stop_reason: string | null; content: { type: string; text?: string }[] }): { output: unknown } | { error: string } {
  if (m.stop_reason === 'refusal') return { error: 'claude_refusal' };
  if (m.stop_reason === 'max_tokens') return { error: 'claude_truncated' };
  const text = m.content.find((x) => x.type === 'text')?.text;
  if (!text) return { error: 'claude_no_text' };
  try {
    return { output: JSON.parse(text) };
  } catch {
    return { error: 'claude_bad_json' };
  }
}

const tokens = (u: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null }) => ({
  inputTokens: u.input_tokens,
  outputTokens: u.output_tokens,
  cacheReadTokens: u.cache_read_input_tokens ?? 0,
  cacheWriteTokens: u.cache_creation_input_tokens ?? 0,
});

const guard = (env: AppEnv['Bindings']) => {
  if (env.ENVIRONMENT !== 'staging' && env.ENVIRONMENT !== 'test') fail(404, 'not_found', 'Not found');
  if (!env.ANTHROPIC_API_KEY) fail(503, 'temporarily_unavailable', 'Claude is not configured');
};

decisionBuildRoutes.post('/ask', async (c) => {
  guard(c.env);
  const b = await parseBody(c, Body);
  const effort = Effort.parse(((await c.req.json()) as { effort?: unknown }).effort);
  const client = new Anthropic({ apiKey: c.env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: 170_000 });
  const message = await client.beta.messages.stream({ ...messageParams(c.env, b, effort), betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }).finalMessage();
  const a = answerOf(message);
  if ('error' in a) fail(502, 'temporarily_unavailable', a.error);
  return c.json({ output: (a as { output: unknown }).output, model: message.model, promptVersion: DECISION_PROMPT_VERSION, guidanceVersion: GUIDANCE_VERSION, ...tokens(message.usage) });
});

/**
 * Many decisions at once through the Message Batches API: half the price, answered within
 * hours. Returns the batch id; GET /batch/:id gives the answers once it has ended.
 */
const BatchBody = z.object({ requests: z.array(z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/), effort: Effort, body: z.unknown() })).min(1).max(2000) });
decisionBuildRoutes.post('/batch', async (c) => {
  guard(c.env);
  const { requests } = await parseBody(c, BatchBody);
  const parsed = requests.map((r) => ({ id: r.id, effort: r.effort, body: Body.safeParse(r.body) }));
  const bad = parsed.find((r) => !r.body.success);
  if (bad) fail(400, 'invalid_input', `request ${bad.id} is not a valid decision`);
  const client = new Anthropic({ apiKey: c.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 60_000 });
  const batch = await client.messages.batches.create({ requests: parsed.map((r) => ({ custom_id: r.id, params: messageParams(c.env, r.body.data!, r.effort) })) });
  return c.json({ batchId: batch.id, promptVersion: DECISION_PROMPT_VERSION, guidanceVersion: GUIDANCE_VERSION });
});

decisionBuildRoutes.get('/batch/:id', async (c) => {
  guard(c.env);
  const id = c.req.param('id');
  if (!/^msgbatch_[A-Za-z0-9]+$/.test(id)) fail(400, 'invalid_input', 'Bad batch id');
  const client = new Anthropic({ apiKey: c.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 60_000 });
  const batch = await client.messages.batches.retrieve(id);
  if (batch.processing_status !== 'ended') return c.json({ status: batch.processing_status, counts: batch.request_counts });
  const results: unknown[] = [];
  for await (const r of await client.messages.batches.results(id)) {
    if (r.result.type === 'succeeded') results.push({ id: r.custom_id, model: r.result.message.model, ...answerOf(r.result.message as never), ...tokens(r.result.message.usage) });
    else results.push({ id: r.custom_id, error: r.result.type });
  }
  return c.json({ status: 'ended', counts: batch.request_counts, promptVersion: DECISION_PROMPT_VERSION, guidanceVersion: GUIDANCE_VERSION, results });
});
