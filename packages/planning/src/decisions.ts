/**
 * Pre-decided choices (D-36). Claude decides these at build time, a second Claude
 * call reviews each one against the training guidance, and the app checks every
 * entry here before using it. At run time they are plain lookups: no network,
 * no model, milliseconds, offline.
 *
 * Two packs:
 * - swaps: for each exercise, the comparable replacements in order of closeness,
 *   each with a short reason and the guidance it rests on. Eligibility (approval,
 *   setting, equipment, restrictions, pain) is still checked at the moment of a swap.
 * - progression: for each load type and training situation, the next step and
 *   the note shown to the person, within hard limits (one step up at most,
 *   10% down at most).
 */
import { EXPERIENCE, LOAD_TYPES, type Experience, type LoadType, type Restriction, type Role, type SetLog } from '@reprhythm/contracts';
import { GUIDANCE_IDS } from './guidance.js';
import { PACK } from './decisions.generated.js';

// ---- Situations -------------------------------------------------------------

/** In priority order: the first that matches is the situation. */
export const SITUATIONS = [
  'too_hard_twice',
  'below_range_twice',
  'stalled_3',
  'top_too_hard',
  'top_of_range',
  'below_range',
  'easy_twice',
  'in_range',
] as const;
export type Situation = (typeof SITUATIONS)[number];

/** Plain definitions: what Claude is told, and what detectSituation implements. */
export const SITUATION_TEXT: Record<Situation, string> = {
  too_hard_twice: 'The person rated the last two sessions of this exercise "too hard".',
  below_range_twice: 'In each of the last two sessions at least one working set fell short of the bottom of the target range (reps, or seconds for holds).',
  stalled_3: 'Three sessions in a row at the same load or band with no more total reps (or seconds) than three sessions ago, and not yet at the top of the range.',
  top_too_hard: 'Last session every working set reached the top of the target range, but the person rated it "too hard".',
  top_of_range: 'Last session every working set reached the top of the target range (at least two sets, or all prescribed if fewer).',
  below_range: 'Last session at least one working set fell short of the bottom of the target range.',
  easy_twice: 'The person rated the last two sessions "easy" but has not reached the top of the range yet.',
  in_range: 'Last session was within the target range, below the top, with no effort flag.',
};

export interface SessionEvidence {
  effortFeedback: 'easy' | 'about_right' | 'too_hard' | null;
  sets: readonly SetLog[];
}
export interface RepTarget {
  sets: number;
  repsMin: number | null;
  repsMax: number | null;
  durationSeconds: number | null;
}

const working = (s: SessionEvidence) => s.sets.filter((x) => (x.reps ?? 0) > 0 || (x.durationSeconds ?? 0) > 0);
const amounts = (s: SessionEvidence, t: RepTarget) => working(s).map((x) => (t.durationSeconds !== null ? x.durationSeconds ?? 0 : x.reps ?? 0));
const lo = (t: RepTarget) => (t.durationSeconds !== null ? t.durationSeconds : t.repsMin);
const hi = (t: RepTarget) => (t.durationSeconds !== null ? t.durationSeconds : t.repsMax);
const top = (s: SessionEvidence, t: RepTarget) => {
  const a = amounts(s, t);
  const max = hi(t);
  return max !== null && a.length >= Math.min(t.sets, 2) && a.every((n) => n >= max);
};
const below = (s: SessionEvidence, t: RepTarget) => {
  const min = lo(t);
  return min !== null && amounts(s, t).some((n) => n < min);
};
const loadKey = (s: SessionEvidence) => {
  const w = working(s);
  const kg = Math.max(-1, ...w.map((x) => x.loadKg ?? -1));
  return `${kg}|${w.map((x) => x.bandLevel).find((b) => !!b) ?? ''}`;
};
const total = (s: SessionEvidence, t: RepTarget) => amounts(s, t).reduce((a, b) => a + b, 0);

/**
 * The training situation from recorded sessions of one exercise, newest first.
 * Sessions without a working set are ignored. Null when there is nothing recorded.
 */
export function detectSituation(history: readonly SessionEvidence[], t: RepTarget): Situation | null {
  const h = history.filter((s) => working(s).length > 0);
  const [a, b, c] = h;
  if (!a) return null;
  if (b && a.effortFeedback === 'too_hard' && b.effortFeedback === 'too_hard') return 'too_hard_twice';
  if (b && below(a, t) && below(b, t)) return 'below_range_twice';
  if (c && !top(a, t) && loadKey(a) === loadKey(b!) && loadKey(b!) === loadKey(c) && total(a, t) <= total(c, t)) return 'stalled_3';
  if (top(a, t)) return a.effortFeedback === 'too_hard' ? 'top_too_hard' : 'top_of_range';
  if (below(a, t)) return 'below_range';
  if (b && a.effortFeedback === 'easy' && b.effortFeedback === 'easy') return 'easy_twice';
  return 'in_range';
}

// ---- Actions ----------------------------------------------------------------

export const ACTIONS = [
  'increase_load', 'hold', 'reduce_load',
  'reduce_assist', 'increase_assist',
  'next_band', 'previous_band',
  'add_reps', 'fewer_reps', 'slow_tempo',
  'add_seconds', 'reduce_seconds',
] as const;
export type Action = (typeof ACTIONS)[number];

/** What each load type may do. Amount limits are in ACTION_LIMITS. */
export const ACTIONS_FOR: Record<LoadType, readonly Action[]> = {
  external_kg: ['increase_load', 'hold', 'reduce_load'],
  machine_kg: ['increase_load', 'hold', 'reduce_load'],
  assisted_kg: ['reduce_assist', 'hold', 'increase_assist'],
  band_level: ['next_band', 'hold', 'previous_band', 'slow_tempo'],
  bodyweight: ['add_reps', 'hold', 'fewer_reps', 'slow_tempo'],
  none: ['add_seconds', 'hold', 'reduce_seconds'],
};

/** Allowed amounts; actions not listed take no amount. One load step up at most; 10% down at most. */
export const ACTION_LIMITS: Partial<Record<Action, readonly number[]>> = {
  reduce_load: [5, 10],
  add_reps: [1, 2],
  fewer_reps: [1, 2],
  add_seconds: [5, 10],
  reduce_seconds: [5, 10],
};

export const ACTION_TEXT: Record<Action, string> = {
  increase_load: 'Add one load step (the exercise\'s smallest increment) next time.',
  hold: 'Keep the same load or band; aim for one more rep where possible.',
  reduce_load: 'Reduce the load by the given percent (5 or 10) and build back up.',
  reduce_assist: 'Use one step less assistance (harder).',
  increase_assist: 'Use one step more assistance (easier).',
  next_band: 'Move to the next heavier band the person owns.',
  previous_band: 'Move to the next lighter band the person owns.',
  add_reps: 'Aim for the given number of extra reps per set (1 or 2).',
  fewer_reps: 'Stop each set the given number of reps earlier (1 or 2) to keep reps in reserve.',
  slow_tempo: 'Same load; lower slowly over about 3 seconds to make each rep harder.',
  add_seconds: 'Hold the given number of seconds longer (5 or 10).',
  reduce_seconds: 'Hold the given number of seconds shorter (5 or 10).',
};

export interface ProgressionDecision {
  action: Action;
  amount: number | null;
  /** Shown to the person, ≤140 characters. */
  note: string;
  evidence: string[];
}

export interface SwapChoice {
  id: string;
  fit: 'close' | 'good' | 'acceptable';
  /** Shown to the person, ≤100 characters. */
  why: string;
  evidence: string[];
}

/** Whose swap ranking applies: the person's most limiting active restriction, or none. */
export const SWAP_PROFILES = ['none', 'pain_injury', 'high_blood_pressure', 'avoid_heavy_straining', 'blood_sugar', 'no_jumping', 'no_floor_work'] as const;
export type SwapProfile = (typeof SWAP_PROFILES)[number];
/** Profiles with their own rankings, most limiting first; blood sugar changes nothing about the movement, so it uses none. */
export const RANKED_PROFILES = ['pain_injury', 'high_blood_pressure', 'avoid_heavy_straining', 'no_jumping', 'no_floor_work'] as const satisfies readonly SwapProfile[];
export type RankedProfile = (typeof RANKED_PROFILES)[number];
export const SWAP_SETTINGS = ['gym', 'home'] as const;
export type SwapSetting = (typeof SWAP_SETTINGS)[number];
/** One restriction situation a ranking was made for: no limit, one, or two together. */
export type SwapCodes = [] | [RankedProfile] | [RankedProfile, RankedProfile];
/** Every combination the pack should cover: none, each profile alone and each pair. */
export const SWAP_CODE_SETS: SwapCodes[] = [
  [],
  ...RANKED_PROFILES.map((p) => [p] as SwapCodes),
  ...RANKED_PROFILES.flatMap((a, i) => RANKED_PROFILES.slice(i + 1).map((b) => [a, b] as SwapCodes)),
];
/** e.g. "home/none", "gym/high_blood_pressure+no_floor_work" (codes in RANKED_PROFILES order). */
export const swapContextKey = (setting: SwapSetting, codes: readonly RankedProfile[]) =>
  `${setting}/${codes.length ? [...codes].sort((a, b) => RANKED_PROFILES.indexOf(a) - RANKED_PROFILES.indexOf(b)).join('+') : 'none'}`;
export const SWAP_CONTEXT_KEYS = SWAP_SETTINGS.flatMap((st) => SWAP_CODE_SETS.map((c) => swapContextKey(st, c)));

/** Main lifts (anchor, primary) progress differently from accessories. */
export const ROLE_CLASSES = ['main', 'accessory'] as const;
export type RoleClass = (typeof ROLE_CLASSES)[number];
export const roleClass = (r: Role): RoleClass => (r === 'anchor' || r === 'primary' ? 'main' : 'accessory');

/** Progression key: load type / situation / experience / role class. */
export const progressionKey = (lt: LoadType, sit: Situation, exp: Experience, rc: RoleClass, caution: Caution = 'none') =>
  `${lt}/${sit}/${exp}/${rc}${caution === 'none' ? '' : `/${caution}`}`;
/**
 * Limits that change how hard to push: strain (high blood pressure, avoid heavy straining: stay
 * further from failure, no breath holding) and pain (a current pain or injury report).
 */
export const CAUTIONS = ['none', 'strain', 'pain'] as const;
export type Caution = (typeof CAUTIONS)[number];
export const CAUTION_TEXT: Record<Caution, string> = {
  none: 'No limit that changes how hard to push.',
  strain: 'High blood pressure or must avoid heavy straining: keep 2 or more reps in reserve, no breath holding, progress conservatively.',
  pain: 'A current pain or injury report: progress conservatively, prefer reps or control over load, back off at any sign of pain.',
};
/** Pain outranks strain. */
export function cautionFor(restrictions: readonly Restriction[]): Caution {
  const codes = new Set(restrictions.filter((r) => r.status === 'active').map((r) => r.code as string));
  if (codes.has('pain_injury')) return 'pain';
  if (codes.has('high_blood_pressure') || codes.has('avoid_heavy_straining')) return 'strain';
  return 'none';
}
/** Every progression scenario the pack should cover. */
export const PROGRESSION_SCENARIOS = CAUTIONS.flatMap((caution) =>
  LOAD_TYPES.flatMap((lt) => SITUATIONS.flatMap((sit) => EXPERIENCE.flatMap((exp) => ROLE_CLASSES.map((rc) => ({ loadType: lt, situation: sit, experience: exp, role: rc, caution, key: progressionKey(lt, sit, exp, rc, caution) }))))),
);

export interface DecisionPack {
  version: string;
  catalogRelease: string | null;
  guidanceVersion: string | null;
  model: string | null;
  /** swap context (see swapContextKey) → exercise id → ranked replacements. */
  swaps: Record<string, Record<string, SwapChoice[]>>;
  /** progressionKey → decision. */
  progression: Record<string, ProgressionDecision>;
}

// ---- Checks -----------------------------------------------------------------

const evidenceOk = (e: readonly string[]) => e.length > 0 && e.every((id) => GUIDANCE_IDS.includes(id));

export function checkProgressionDecision(loadType: LoadType, d: ProgressionDecision): string[] {
  const issues: string[] = [];
  if (!ACTIONS_FOR[loadType].includes(d.action)) issues.push(`${d.action} is not allowed for ${loadType}`);
  const allowed = ACTION_LIMITS[d.action];
  if (allowed ? d.amount === null || !allowed.includes(d.amount) : d.amount !== null) issues.push(`${d.action}: amount ${d.amount} not allowed`);
  if (!d.note.trim() || d.note.length > 140) issues.push('note must be 1–140 characters');
  if (!evidenceOk(d.evidence)) issues.push('evidence must cite known guidance ids');
  return issues;
}

export function checkSwapChoices(fromId: string, choices: readonly SwapChoice[], known: (id: string) => boolean): string[] {
  const issues: string[] = [];
  const seen = new Set<string>();
  for (const c of choices) {
    if (c.id === fromId) issues.push(`${fromId}: lists itself`);
    if (!known(c.id)) issues.push(`${fromId}: unknown exercise ${c.id}`);
    if (seen.has(c.id)) issues.push(`${fromId}: ${c.id} listed twice`);
    seen.add(c.id);
    if (!c.why.trim() || c.why.length > 100) issues.push(`${fromId}→${c.id}: reason must be 1–100 characters`);
    if (!evidenceOk(c.evidence)) issues.push(`${fromId}→${c.id}: evidence must cite known guidance ids`);
  }
  if (choices.length > 10) issues.push(`${fromId}: more than 10 choices`);
  return issues;
}

/** Every issue in a pack; an empty list means it is safe to ship. */
export function checkPack(pack: DecisionPack, known: (id: string) => boolean): string[] {
  const issues: string[] = [];
  for (const [profile, byFrom] of Object.entries(pack.swaps)) {
    if (!SWAP_CONTEXT_KEYS.includes(profile)) { issues.push(`unknown swap context ${profile}`); continue; }
    for (const [from, list] of Object.entries(byFrom ?? {})) {
      if (!known(from)) issues.push(`unknown exercise ${from}`);
      issues.push(...checkSwapChoices(from, list, known).map((x) => `${profile}: ${x}`));
    }
  }
  const keys = new Map(PROGRESSION_SCENARIOS.map((sc) => [sc.key, sc]));
  for (const [key, d] of Object.entries(pack.progression)) {
    const sc = keys.get(key);
    if (!sc) issues.push(`unknown progression scenario ${key}`);
    else issues.push(...checkProgressionDecision(sc.loadType, d).map((x) => `${key}: ${x}`));
  }
  return issues;
}

// ---- Lookups ----------------------------------------------------------------

let active: DecisionPack = PACK;

/** The pack in use. */
export const decisionPack = (): DecisionPack => active;
/** For tests: use another pack (or the built-in one again with no argument). */
export function useDecisionPack(p?: DecisionPack) {
  active = p ?? PACK;
}

/** The person's most limiting active restriction that has its own swap ranking, else none. */
export function swapProfile(restrictions: readonly Restriction[]): SwapProfile {
  const codes = new Set(restrictions.filter((r) => r.status === 'active').map((r) => r.code));
  return SWAP_PROFILES.find((p) => p !== 'none' && codes.has(p as Restriction['code'])) ?? 'none';
}

/**
 * The rankings to try, best match first: the person's two most limiting restrictions together,
 * then each alone, then none. Eligibility is still checked on every choice at runtime.
 */
export function swapContexts(setting: SwapSetting, restrictions: readonly Restriction[]): string[] {
  const codes = new Set(restrictions.filter((r) => r.status === 'active').map((r) => r.code as string));
  const mine = RANKED_PROFILES.filter((p) => codes.has(p));
  const keys = [mine.length >= 2 ? swapContextKey(setting, mine.slice(0, 2)) : null, ...mine.slice(0, 2).map((p) => swapContextKey(setting, [p])), swapContextKey(setting, [])];
  return keys.filter((k): k is string => k !== null);
}

/** Claude's ranked replacements for an exercise in one swap context, or null when the pack has none. */
export function swapChoices(fromId: string, context: string): readonly SwapChoice[] | null {
  return active.swaps[context]?.[fromId] ?? null;
}

/** The pre-decided next step for a scenario, or null when the pack has none (or it fails the checks). */
export function progressionDecision(loadType: LoadType, situation: Situation, experience: Experience, role: RoleClass, caution: Caution = 'none'): ProgressionDecision | null {
  const d = active.progression[progressionKey(loadType, situation, experience, role, caution)] ?? (caution === 'none' ? undefined : active.progression[progressionKey(loadType, situation, experience, role)]);
  return d && checkProgressionDecision(loadType, d).length === 0 ? d : null;
}
