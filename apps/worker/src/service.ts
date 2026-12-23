/** Planning service: program lifecycle, Today derivation and workout building. */
import { ProgramBody, TARGETS, isPrescribable, type Experience } from '@reprhythm/contracts';
import type { Program, Setting, TodayView, Workout } from '@reprhythm/contracts';
import { repairProgram,
  GUIDANCE_VERSION,
  MAJOR_MUSCLES,
  PRIORITY_AREAS,
  areaForTarget,
  areaKey,
  planQualityReport,
  priorityAreas,
  weeklyCoverage,
  POLICY_VERSION,
  TEMPLATE_VERSION,
  buildWorkout,
  composeFromTemplate,
  localDateInZone,
  scheduleCheckIn,
  addDays,
  resolveDay,
  rotationFor,
  blockChanges,
  blockPosition,
  templateIdFor,
  upperKitThin,
  validateProgram,
  cardioDose,
  impactfulCardio,
  type BuiltWorkout,
  type CatalogView,
  cleanRationale,
  musclesTrained,
  mainTargetsOf,
  type PlanningContext,
  isEligible,
  findSubstitutes,
  pickExercise,
  areaCeiling,
  bodyMassIndex,
  personAdjust,
} from '@reprhythm/planning';
import type { Env } from './env.js';
import { exercisesByIdAnyStatus, getCatalog } from './catalog.js';
import { composeWithClaude, PROMPT_VERSION } from './claude.js';
import { libraryCandidates, librarySignature } from './library.js';
import { historyLookup, historyRecords, pinsFor, extrasFor, planningContext, type DayOverride, type UserState, type WorkoutRow } from './state.js';
import { canonical, fail, newId, nowIso, sha256Hex } from './util.js';

type Profile = NonNullable<UserState['profile']>;
/** The cardio dose level when it is above the earlier default; null otherwise (D-35). */
function cardioLevel(p: Profile): 'moderate' | 'high' | null {
  const level = cardioDose(p.goals, p.startingPoint)?.level;
  return level === 'moderate' || level === 'high' ? level : null;
}
/**
 * What Claude gets about cardio: the same dose for everyone with a fat-loss goal (already sent as a goal),
 * so nothing about the body-shape choice can be inferred from it. Low impact for all is safe for all;
 * a lighter real dose is applied to the returned plan by `fitCardioDose`.
 */
export const CLAUDE_CARDIO = { minutesPerSession: 20, minMinutesPerSession: 10, lowImpactOnly: true } as const;
export function cardioFor(p: Profile): typeof CLAUDE_CARDIO | null {
  return cardioDose(p.goals, p.startingPoint) ? CLAUDE_CARDIO : null;
}
/** Shortens conditioning in a Claude plan to the person's own dose when it is below the shared one. */
/**
 * Claude is told one shared fat-loss cardio dose (so the body-shape answer never leaves the Worker);
 * the saved plan then gets this person's real dose, the same as their starter plan would (D-35).
 */
export function fitCardioDose<B extends { slots: { items: { role: string; durationSeconds: number | null }[] }[] }>(body: B, minutes: number | undefined): B {
  if (!minutes || minutes === CLAUDE_CARDIO.minutesPerSession) return body;
  const dose = minutes * 60;
  return { ...body, slots: body.slots.map((s) => ({ ...s, items: s.items.map((i) => (i.role === 'conditioning' && i.durationSeconds !== null ? { ...i, durationSeconds: dose } : i)) })) };
}

/** Inputs whose change makes the program itself stale (D2). Equipment and weekday moves are handled by the builder. */
/** Age and BMI for the plan builder (D-43). */
export function personOf(p: { ageYears?: number; heightCm?: number | null; weightKg?: number | null }): { ageYears?: number; bmi: number | null } {
  return { ageYears: p.ageYears, bmi: bodyMassIndex(p.heightCm, p.weightKg) };
}

/** Only the bands that change a plan, so most people's signatures stay the same (D-43). */
function personBand(p: { ageYears: number; heightCm: number | null; weightKg: number | null }): string | null {
  const { bmi } = personOf(p);
  const age = p.ageYears;
  const b = bmi ?? 0;
  const parts = [age >= 60 || (age >= 50 && b >= 30) ? 'gentle' : age >= 55 ? 'mild' : null, b >= 30 ? 'bmi30' : null].filter(Boolean);
  return parts.length ? parts.join('+') : null;
}

export async function programSignature(state: UserState): Promise<string> {
  const p = state.profile!;
  return sha256Hex(
    canonical({
      // Template and prompt versions are not inputs: a template bump rebuilds only template plans (below), and a saved Claude plan stays valid.
      v: [POLICY_VERSION],
      goals: [...p.goals].sort(),
      primaryGoal: p.primaryGoal,
      // Order matters: the first priority gets session room first, and only the first three count.
      focus: p.focusAreas,
      experience: p.experience,
      days: p.weekdays.length,
      minutes: Math.round(p.sessionMinutes / 15) * 15,
      settings: [state.equipment.gym ? 'gym' : null, state.equipment.home ? 'home' : null],
      ...(personBand(p) ? { person: personBand(p) } : {}),
      // Only a cardio dose above the earlier default is an input, so existing plans keep their signature (D-35).
      ...(cardioLevel(p) !== null ? { cardio: cardioLevel(p) } : {}),
    }),
  );
}

function contexts(env: Env, state: UserState) {
  return { gymCtx: planningContext(state, 'gym'), homeCtx: planningContext(state, 'home') };
}

interface ProgramRow {
  id: string;
  revision: number;
  status: 'active' | 'superseded';
  source: Program['source'];
  template_id: string | null;
  model: string | null;
  prompt_version: string | null;
  catalog_release: string;
  policy_version: string;
  input_signature: string;
  start_date: string;
  body: string;
  created_at: string;
}

function programFromRow(r: ProgramRow): Program {
  return { id: r.id, revision: r.revision, status: r.status, source: r.source, templateId: r.template_id, model: r.model, promptVersion: r.prompt_version, catalogRelease: r.catalog_release, policyVersion: r.policy_version, inputSignature: r.input_signature, startDate: r.start_date, body: JSON.parse(r.body) as ProgramBody, createdAt: r.created_at };
}

async function activeProgram(env: Env, accountId: string): Promise<Program | null> {
  const row = await env.DB.prepare("SELECT * FROM programs WHERE account_id = ? AND status = 'active'").bind(accountId).first<ProgramRow>();
  return row ? programFromRow(row) : null;
}

/**
 * Replaces the program this request read (`state.program`) with a new active
 * one, atomically. If another request (a second device opening Today at the
 * same moment) already replaced it, nothing is written and the program that
 * request activated is returned with `stored: false`. Never fails on the
 * one-active-program index.
 */
export async function storeProgram(env: Env, state: UserState, body: ProgramBody, meta: { source: Program['source']; templateId: string | null; model: string | null; signature: string; release: string; startDate: string }): Promise<{ program: Program; stored: boolean }> {
  const id = newId('prg_');
  const now = nowIso();
  const revision = (state.program?.revision ?? 0) + 1;
  const stmts = [];
  // Supersede only the program this request read; the insert below then runs only if no program is active.
  if (state.program) stmts.push(env.DB.prepare("UPDATE programs SET status = 'superseded' WHERE id = ? AND status = 'active'").bind(state.program.id));
  stmts.push(
    env.DB.prepare(
      `INSERT INTO programs (id, account_id, revision, status, source, template_id, model, prompt_version, catalog_release, policy_version, input_signature, start_date, body, created_at)
       SELECT ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM programs WHERE account_id = ? AND status = 'active')`,
    ).bind(id, state.accountId, revision, meta.source, meta.templateId, meta.model, meta.model ? PROMPT_VERSION : null, meta.release, POLICY_VERSION, meta.signature, meta.startDate, JSON.stringify(body), now, state.accountId),
  );
  let inserted = false;
  try {
    const res = await env.DB.batch(stmts);
    inserted = (res[res.length - 1]?.meta.changes ?? 0) > 0;
  } catch (e) {
    // Belt and braces: a concurrent writer can still trip the unique index; the batch is rolled back.
    if (!/UNIQUE|constraint/i.test(String(e))) throw e;
  }
  if (!inserted) {
    const current = await activeProgram(env, state.accountId);
    if (!current) throw new Error('program_activation_failed');
    state.program = current;
    return { program: current, stored: false };
  }
  const program: Program = { id, revision, status: 'active', source: meta.source, templateId: meta.templateId, model: meta.model, promptVersion: meta.model ? PROMPT_VERSION : null, catalogRelease: meta.release, policyVersion: POLICY_VERSION, inputSignature: meta.signature, startDate: meta.startDate, body, createdAt: now };
  state.program = program;
  return { program, stored: true };
}

export function todayFor(state: UserState, tzOverride?: string | null): { date: string; tz: string } {
  const tz = tzOverride || state.profile?.timeZone || 'UTC';
  return { date: localDateInZone(new Date(), tz), tz };
}

/** Exercise ids the program names that are no longer approved (or gone). */
export function unpublishedIds(program: Program, catalog: CatalogView): string[] {
  const ids = program.body.slots.flatMap((s) => s.items.flatMap((i) => [i.gymExerciseId, i.homeExerciseId])).filter((x): x is string => !!x);
  return [...new Set(ids)].filter((id) => {
    const e = catalog.get(id);
    return !e || !isPrescribable(e);
  });
}

/**
 * The program every view must use (Today, "Why this plan?", workouts). Rebuilt
 * from the template when its inputs changed (profile, template version) or when
 * it names exercises that are not approved any more. Returns null when no
 * approved exercise fits yet (Today then shows the coverage gap).
 */
export async function ensureTemplateProgram(env: Env, state: UserState, catalog: { view: CatalogView; release: string }): Promise<{ program: Program | null; created: boolean }> {
  const signature = await programSignature(state);
  const current = state.program;
  const outdatedTemplate = current?.source === 'template' && !(current.templateId ?? '').startsWith(`${TEMPLATE_VERSION}/`);
  if (current && current.inputSignature === signature && !outdatedTemplate && unpublishedIds(current, catalog.view).length === 0) return { program: current, created: false };
  const draft = composeTemplate(env, state, catalog.view);
  if (!draft) return { program: null, created: false };
  const { program, stored } = await storeProgram(env, state, draft.body, { source: 'template', templateId: draft.templateId, model: null, signature, release: catalog.release, startDate: draft.startDate });
  return { program, created: stored };
}

function composeTemplate(env: Env, state: UserState, catalog: CatalogView): { body: ProgramBody; templateId: string; startDate: string } | null {
  const p = state.profile!;
  const { gymCtx, homeCtx } = contexts(env, state);
  const body = composeFromTemplate({ daysPerWeek: p.weekdays.length, experience: p.experience, primaryGoal: p.primaryGoal, goals: p.goals, focusAreas: p.focusAreas, gymCtx, homeCtx, catalog, sessionMinutes: p.sessionMinutes, startingPoint: p.startingPoint, ...personOf(p) });
  if (body.slots.length === 0 || body.slots.every((s) => s.items.length === 0)) return null;
  const { date } = todayFor(state);
  return { body, templateId: templateIdFor(p.weekdays.length, p.experience, p.primaryGoal, upperKitThin(gymCtx ?? homeCtx, catalog)), startDate: state.program && state.program.body.slots.length === body.slots.length ? state.program.startDate : date };
}

/**
 * The program a changed setup would get, built in memory and never stored (previews). The same as
 * ensureTemplateProgram's choice: the current program when its inputs are unchanged.
 */
export async function previewProgram(env: Env, state: UserState, catalog: { view: CatalogView; release: string }): Promise<Program | null> {
  const signature = await programSignature(state);
  const current = state.program;
  const outdatedTemplate = current?.source === 'template' && !(current.templateId ?? '').startsWith(`${TEMPLATE_VERSION}/`);
  if (current && current.inputSignature === signature && !outdatedTemplate && unpublishedIds(current, catalog.view).length === 0) return current;
  const draft = composeTemplate(env, state, catalog.view);
  if (!draft) return null;
  return { id: 'preview', revision: 0, status: 'active', source: 'template', templateId: draft.templateId, model: null, promptVersion: null, catalogRelease: catalog.release, policyVersion: POLICY_VERSION, inputSignature: signature, startDate: draft.startDate, body: draft.body, createdAt: nowIso() };
}

export type PrepareOutcome =
  | { status: 'reused'; program: Program }
  | { status: 'generated'; program: Program; model: string }
  | { status: 'template'; program: Program; reason: string }
  | { status: 'library'; program: Program };

/** Test-only: replace the first exercise id of the proposal with one the catalog does not have. */
function sabotage(raw: unknown): unknown {
  const r = structuredClone(raw) as { slots?: { items?: { gymExerciseId?: string | null; homeExerciseId?: string | null }[] }[] };
  const item = r?.slots?.[0]?.items?.[0];
  if (item) {
    if (item.gymExerciseId) item.gymExerciseId = 'not_a_catalog_exercise';
    if (item.homeExerciseId) item.homeExerciseId = 'not_a_catalog_exercise';
  }
  return r;
}

/** Keep Claude's rationale within the stored limits instead of rejecting a good plan over wording length. */
function tidyRationale(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const r = raw as { rationale?: unknown };
  if (!Array.isArray(r.rationale)) return raw;
  const cut = (x: unknown, n: number) => (typeof x === 'string' ? (x.length > n ? `${x.slice(0, n - 1)}…` : x) : '');
  return {
    ...r,
    rationale: r.rationale.slice(0, 8).map((e: { change?: unknown; why?: unknown; evidence?: unknown; targets?: unknown; exerciseIds?: unknown }) => ({
      change: cut(e?.change, 240),
      why: cut(e?.why, 360),
      evidence: Array.isArray(e?.evidence) ? e.evidence.filter((x): x is string => typeof x === 'string').slice(0, 4) : [],
      targets: Array.isArray(e?.targets) ? e.targets.filter((x): x is string => typeof x === 'string' && (TARGETS as readonly string[]).includes(x)).slice(0, 3) : [],
      exerciseIds: Array.isArray(e?.exerciseIds) ? e.exerciseIds.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 80)).slice(0, 3) : [],
    })),
  };
}

export type GenerationState = 'personal' | 'running' | 'not_started' | 'failed' | 'off';
export interface GenerationStatus {
  state: GenerationState;
  /** Machine reason for failed/off. */
  reason: string | null;
  /** One short line for the app. */
  message: string;
  canRetry: boolean;
  model: string | null;
  lastAttemptAt: string | null;
}

const FAIL_MESSAGE: Array<[RegExp, string]> = [
  [/^stale_running/, 'Designing your personal plan didn’t finish, so your starter plan stays.'],
  [/^quality:.*priority_/, 'The personal plan didn’t give your priorities enough extra work, so your starter plan stays.'],
  [/^quality:.*coverage_/, 'The personal plan trained a muscle less than twice a week, so your starter plan stays.'],
  [/^quality:.*overdose_/, 'The personal plan gave a muscle too many sets, so your starter plan stays.'],
  [/^stale_inputs/, 'Your settings changed while it was being designed.'],
  [/time|minutes|too_long/i, 'The personal plan didn’t fit your session time, so your starter plan stays.'],
  [/timeout|timed out|ECONN|aborted|network|connection/i, 'Couldn’t reach the plan designer, so your starter plan stays.'],
  [/refusal|truncated|no_text|bad_json/, 'The plan designer didn’t return a usable plan, so your starter plan stays.'],
];

/**
 * Where personalisation stands for the current plan inputs. Reads only: never
 * starts a generation (the app asks via the prepare route).
 */
export async function generationStatus(env: Env, state: UserState): Promise<GenerationStatus> {
  const program = state.program;
  const base = { reason: null, canRetry: false, model: null, lastAttemptAt: null };
  const signature = await programSignature(state);
  if (program && program.source !== 'template' && program.inputSignature === signature) return { ...base, state: 'personal', message: 'Personal plan', model: program.model };
  if (!env.ANTHROPIC_API_KEY) return { ...base, state: 'off', reason: 'claude_unconfigured', message: 'Your plan' };
  const budgetLeft = (await generationBudget(env, state.accountId)).left;
  const last = await env.DB.prepare('SELECT status, outcome, model, created_at FROM generation_requests WHERE account_id = ? AND input_signature = ? ORDER BY created_at DESC LIMIT 1')
    .bind(state.accountId, signature)
    .first<{ status: string; outcome: string | null; model: string | null; created_at: string }>();
  if (last?.status === 'running' && Date.parse(last.created_at) > Date.now() - STALE_RUNNING_MS) {
    return { ...base, state: 'running', message: 'Your plan · a more personal version is being prepared', lastAttemptAt: last.created_at };
  }
  // A run that died is reported as the failure it is (with Try again), never as "designing" or "not started":
  // "not started" would make the app quietly start another paid run.
  const stalled = last?.status === 'running';
  if (last && (stalled || ['rejected', 'failed', 'uncertain'].includes(last.status))) {
    const outcome = stalled ? 'stale_running' : last.outcome ?? last.status;
    const message = FAIL_MESSAGE.find(([re]) => re.test(outcome))?.[1] ?? 'A more personal version isn’t ready yet. Your plan works as it is.';
    return { state: 'failed', reason: outcome, message: budgetLeft ? message : `${message} Monthly limit reached.`, canRetry: budgetLeft, model: last.model, lastAttemptAt: last.created_at };
  }
  if (!budgetLeft) return { ...base, state: 'failed', reason: 'budget_exhausted', message: 'Your plan · personal versions resume next month' };
  // No attempt for these inputs yet (or the personal plan was retired because an exercise left the catalog).
  return { ...base, state: 'not_started', message: 'Your plan', lastAttemptAt: last?.created_at ?? null };
}

export function monthStart(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

const capFrom = (raw: string | undefined, fallback: number) => {
  const n = Number(raw ?? fallback);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
};

/**
 * Paid-call budget for this calendar month (UTC). Every call counts, whatever
 * its outcome: running, succeeded, rejected, failed and uncertain rows alike,
 * and a repair turn adds one more call to its row (`calls`).
 */
export function generationCaps(env: Env): { perAccount: number; global: number } {
  return { perAccount: capFrom(env.GENERATION_CAP_PER_MONTH, 10), global: capFrom(env.GENERATION_CAP_GLOBAL, 200) };
}

export async function generationBudget(env: Env, accountId: string): Promise<{ accountUsed: number; globalUsed: number; left: boolean }> {
  const caps = generationCaps(env);
  const since = monthStart();
  const row = await env.DB.prepare(
    `SELECT (SELECT COALESCE(SUM(calls), 0) FROM generation_requests WHERE account_id = ? AND created_at >= ?) AS mine,
            (SELECT COALESCE(SUM(calls), 0) FROM generation_requests WHERE created_at >= ?) AS everyone`,
  ).bind(accountId, since, since).first<{ mine: number; everyone: number }>();
  const accountUsed = row?.mine ?? 0;
  const globalUsed = row?.everyone ?? 0;
  return { accountUsed, globalUsed, left: accountUsed < caps.perAccount && globalUsed < caps.global };
}

/** SQL condition (and its binds) that holds while one more call fits both caps. */
function budgetCondition(env: Env, accountId: string): { sql: string; binds: (string | number)[] } {
  const caps = generationCaps(env);
  const since = monthStart();
  return {
    sql: `(SELECT COALESCE(SUM(calls), 0) FROM generation_requests WHERE account_id = ? AND created_at >= ?) < ?
      AND (SELECT COALESCE(SUM(calls), 0) FROM generation_requests WHERE created_at >= ?) < ?`,
    binds: [accountId, since, caps.perAccount, since, caps.global],
  };
}

/** Rows still "running" after this long lost their worker; they become `uncertain` (still counted). */
/** A run takes at most two Claude calls of up to 170 s each; one still running after this has died. */
export const STALE_RUNNING_MS = 7 * 60_000;

/** Marks this account's abandoned running rows as uncertain. They may have been billed, so they are kept and counted. */
export async function retireStaleRuns(env: Env, accountId: string, now = Date.now()): Promise<void> {
  await env.DB.prepare("UPDATE generation_requests SET status = 'uncertain', outcome = 'stale_running', updated_at = ? WHERE account_id = ? AND status = 'running' AND created_at < ?")
    .bind(new Date(now).toISOString(), accountId, new Date(now - STALE_RUNNING_MS).toISOString())
    .run();
}

/**
 * Takes the first call of a new generation: one statement that inserts the
 * running row only while both monthly caps allow one more call. The unique
 * running index refuses a second concurrent generation for the account.
 */
export async function claimGeneration(env: Env, accountId: string, signature: string, reqId = newId('gen_')): Promise<{ status: 'claimed'; id: string } | { status: 'already_running' | 'budget_exhausted' }> {
  const now = nowIso();
  const cond = budgetCondition(env, accountId);
  try {
    const res = await env.DB.prepare(
      `INSERT INTO generation_requests (id, account_id, kind, input_signature, status, calls, created_at, updated_at)
       SELECT ?, ?, 'program', ?, 'running', 1, ?, ? WHERE ${cond.sql}`,
    ).bind(reqId, accountId, signature, now, now, ...cond.binds).run();
    return res.meta.changes ? { status: 'claimed', id: reqId } : { status: 'budget_exhausted' };
  } catch (e) {
    if (/UNIQUE|constraint/i.test(String(e))) return { status: 'already_running' };
    throw e;
  }
}

/** Takes one more call (a repair turn) for a running generation, if both caps allow it. */
export async function claimRepairCall(env: Env, accountId: string, reqId: string): Promise<boolean> {
  const cond = budgetCondition(env, accountId);
  const res = await env.DB.prepare(`UPDATE generation_requests SET calls = calls + 1, updated_at = ? WHERE id = ? AND status = 'running' AND ${cond.sql}`)
    .bind(nowIso(), reqId, ...cond.binds)
    .run();
  return !!res.meta.changes;
}

/**
 * Personalise with Claude when it can materially improve the plan: no Claude
 * program yet for these inputs, or an explicit request. Reuses otherwise.
 */
/**
 * `rejectForTest` (staging and test only): puts an unknown exercise id into
 * every proposal before the real validator runs, so the fallback path (starter
 * kept, accurate failed status) can be checked end to end.
 */
/** Plan inputs the gate needs: the person's training choices and kit, nothing identifying. */
export type GateProfile = Pick<NonNullable<UserState['profile']>, 'weekdays' | 'experience' | 'primaryGoal' | 'goals' | 'focusAreas' | 'sessionMinutes' | 'defaultSetting' | 'startingPoint'> & Partial<Pick<NonNullable<UserState['profile']>, 'ageYears' | 'heightCm' | 'weightKg'>>;

/**
 * The bar every designed plan must clear, live or from the library (D-42): schema, approved
 * and eligible exercises for this kit and these limits, time, the template's dose targets
 * (priorities get real extra work, nothing loses coverage) and low-impact cardio when needed.
 */
export function planGate(x: { catalog: CatalogView; gymCtx: PlanningContext | null; homeCtx: PlanningContext | null; profile: GateProfile; rejectForTest?: boolean }) {
  const { catalog, gymCtx, homeCtx } = x;
  const p = x.profile;
  const opts = { rejectForTest: x.rejectForTest };
  const catalogView = catalog;
  // Same bar as the template: priorities get real extra work and nothing loses coverage.
  const venue = p.defaultSetting === 'home' && homeCtx ? 'home' : gymCtx ? 'gym' : 'home';
  const balanced = composeFromTemplate({ daysPerWeek: p.weekdays.length, experience: p.experience, primaryGoal: p.primaryGoal, goals: p.goals, focusAreas: [], gymCtx, homeCtx, catalog: catalogView, sessionMinutes: p.sessionMinutes, startingPoint: p.startingPoint, ...personOf(p) });
  const areas = priorityAreas(p.focusAreas);
  const bc = weeklyCoverage(balanced, catalogView, venue, p.weekdays.length);
  const doseTargets = {
    venue,
    // Never asks for more than the rules' own weekly ceiling for that muscle.
    priorityAreas: areas.map((a) => ({ area: a, muscles: PRIORITY_AREAS[a].targets, balancedDirect: bc[areaKey(a)]?.direct ?? 0, minimumDirect: Math.min(Math.ceil((bc[areaKey(a)]?.direct ?? 0) * 1.3), areaCeiling(p.experience, a)), minimumSessions: 2 })),
    muscles: Object.fromEntries(MAJOR_MUSCLES.map((m) => [m, { balancedDirect: bc[m]?.direct ?? 0, minimumSessions: Math.min(2, bc[m]?.sessions ?? 0), maximumWeighted: Math.floor(Math.max(24, ((bc[m]?.direct ?? 0) + (bc[m]?.indirect ?? 0)) * 1.6)) }])),
  };
  const examine = (raw: unknown, allowlist: Set<string>) => {
    const parsed = ProgramBody.safeParse(tidyRationale(opts.rejectForTest ? sabotage(raw) : raw));
    if (!parsed.success) return { body: null, problems: parsed.error.issues.slice(0, 6).map((i) => `schema: ${i.path.join('.')} ${i.message}`), codes: ['schema'] };
    const checked = validateProgram(repairProgram(parsed.data).body, { catalog: catalogView, gymCtx, homeCtx, sessionMinutes: p.sessionMinutes, allowlist });
    if (!checked.ok) return { body: null, problems: checked.issues.slice(0, 8).map((i) => `${i.path}: ${i.message}`), codes: checked.issues.slice(0, 6).map((i) => `${i.code}@${i.path}`) };
    const report = planQualityReport(checked.body, balanced, catalogView, venue, p.focusAreas, p.weekdays.length, p.experience);
    // Fat-loss cardio for extra weight must be low-impact (D-35).
    const impact = cardioDose(p.goals, p.startingPoint)?.lowImpactOnly ? impactfulCardio(checked.body, catalogView) : [];
    if (impact.length) report.push({ code: 'cardio_impact', detail: `conditioning must be low-impact (walking, bike or elliptical); replace ${impact.join(', ')}` } as (typeof report)[number]);
    // Store the explanation without number claims; the app shows numbers from the plan itself.
    const fitted = fitCardioDose(checked.body, cardioDose(p.goals, p.startingPoint)?.minutesPerSession);
    const body = fitted.rationale ? { ...fitted, rationale: cleanRationale(fitted.rationale, fitted) } : fitted;
    return { body: report.length ? null : body, problems: report.map((r) => r.detail), codes: report.length ? [`quality:${report.map((r) => r.code).join(',')}`] : [] };
  };
  return { venue, doseTargets, examine, balanced };
}

/**
 * A library plan is written for one place; for a person who also trains at the other place,
 * each item gets that place's exercise by the reviewed swap order (then the template's own
 * pick for the movement), so the Gym/Home choice works as it does on any plan.
 */
export function fillOtherPlace(body: ProgramBody, place: 'gym' | 'home', ctx: PlanningContext, catalog: CatalogView, experience: Experience): ProgramBody {
  const key = place === 'gym' ? 'gymExerciseId' : 'homeExerciseId';
  const fromKey = place === 'gym' ? 'homeExerciseId' : 'gymExerciseId';
  const out = structuredClone(body);
  for (const slot of out.slots) {
    const used = new Set<string>(slot.items.map((i) => i[key]).filter((x): x is string => !!x));
    for (const it of slot.items) {
      if (it[key]) continue;
      const from = it[fromKey] ? catalog.get(it[fromKey]!) : undefined;
      // Both places share the item's dose and movement, so the stand-in must train that movement the same way (reps or timed).
      const sameMode = (e: { execution: { mode: string }; patterns: readonly string[] }) => e.patterns.includes(it.pattern) && (!from || e.execution.mode === from.execution.mode);
      const swap = from ? findSubstitutes({ from, role: it.role, ctx, catalog, limit: 8 }).find((e) => !used.has(e.id) && sameMode(e)) : undefined;
      const picked = swap ?? pickExercise({ role: it.role, pattern: it.pattern, targets: it.targets } as Parameters<typeof pickExercise>[0], place, ctx, catalog, experience, used);
      const pick = picked && sameMode(picked) ? picked : null;
      if (pick) { it[key] = pick.id; used.add(pick.id); }
    }
  }
  return out;
}

/**
 * The first library plan for this person's choices whose kit they have and that passes the
 * same gate as a live design for their own kit and limits; stored as their plan. Null when none fits.
 */
export async function fromLibrary(env: Env, state: UserState, catalog: { view: CatalogView; release: string }, startDate: string, signature: string): Promise<Program | null> {
  const p = state.profile;
  if (!p) return null;
  const { gymCtx, homeCtx } = contexts(env, state);
  const venue = p.defaultSetting === 'home' && homeCtx ? 'home' : gymCtx ? 'gym' : homeCtx ? 'home' : null;
  const ctx = venue === 'gym' ? gymCtx : homeCtx;
  if (!venue || !ctx) return null;
  const key = librarySignature({ goal: p.primaryGoal, goals: p.goals, experience: p.experience, days: p.weekdays.length, minutes: p.sessionMinutes, limits: state.restrictions.filter((r) => r.status === 'active').map((r) => r.code), focus: p.focusAreas, startingPoint: p.startingPoint, ...personOf(p) });
  const candidates = libraryCandidates(key, venue, ctx.inventory);
  if (!candidates.length) return null;
  const { examine } = planGate({ catalog: catalog.view, gymCtx, homeCtx, profile: p });
  // Same allowlist as a live design: everything eligible at each place the person has set up.
  const allow = new Set([gymCtx, homeCtx].flatMap((c2) => (c2 ? catalog.view.all().filter((e) => isEligible(e, c2)).map((e) => e.id) : [])));
  const other = venue === 'gym' ? homeCtx : gymCtx;
  for (const c of candidates) {
    const filled = structuredClone(other ? fillOtherPlace(c.body, venue === 'gym' ? 'home' : 'gym', other, catalog.view, p.experience) : c.body);
    // Library plans are written per scenario, not per person: age and body size apply here too (D-43).
    personAdjust(filled.slots, { daysPerWeek: p.weekdays.length, experience: p.experience, primaryGoal: p.primaryGoal, goals: p.goals, focusAreas: p.focusAreas, gymCtx, homeCtx, catalog: catalog.view, ...personOf(p) });
    const body = filled;
    const r = examine(body, allow);
    if (!r.body) continue;
    const saved = await storeProgram(env, state, { ...r.body, guidanceVersion: GUIDANCE_VERSION }, { source: 'library', templateId: null, model: null, signature, release: catalog.release, startDate });
    return saved.stored ? saved.program : null;
  }
  return null;
}

export async function personaliseProgram(env: Env, state: UserState, opts: { force: boolean; rejectForTest?: boolean }): Promise<PrepareOutcome> {
  if (opts.rejectForTest && env.ENVIRONMENT !== 'staging' && env.ENVIRONMENT !== 'test') fail(400, 'invalid_input', 'Not available');
  const catalog = await getCatalog(env);
  const ensured = await ensureTemplateProgram(env, state, catalog);
  if (!ensured.program) fail(409, 'unsupported_scenario', 'No approved exercises fit your equipment yet');
  const program = ensured.program!;
  const signature = await programSignature(state);
  if (!opts.force && program.source !== 'template' && program.inputSignature === signature) return { status: 'reused', program };
  // A reviewed library plan for these choices, if one passes the gate for this person (D-42): no API call.
  if (!opts.force) {
    const lib = await fromLibrary(env, state, catalog, program.startDate, signature);
    if (lib) return { status: 'library', program: lib };
  }
  if (!env.ANTHROPIC_API_KEY) return { status: 'template', program, reason: 'claude_unconfigured' };

  await retireStaleRuns(env, state.accountId);
  if (!(await generationBudget(env, state.accountId)).left) return { status: 'template', program, reason: 'budget_exhausted' };

  // Same inputs already failed (or ended uncertain) recently: keep the template plan instead of paying for the same answer again.
  if (!opts.force) {
    const recent = await env.DB.prepare("SELECT 1 AS x FROM generation_requests WHERE account_id = ? AND input_signature = ? AND status IN ('rejected','failed','uncertain') AND created_at >= ? LIMIT 1")
      .bind(state.accountId, signature, new Date(Date.now() - 24 * 3600_000).toISOString())
      .first();
    if (recent) return { status: 'template', program, reason: 'recently_failed' };
  }

  // Unique index on (account_id) WHERE status='running' dedupes devices/taps; the insert itself checks both caps.
  const claim = await claimGeneration(env, state.accountId, signature);
  if (claim.status !== 'claimed') return { status: 'template', program, reason: claim.status };
  const reqId = claim.id;
  const finish = (status: string, outcome: string, extra: { model?: string; inTok?: number; outTok?: number } = {}) =>
    env.DB.prepare('UPDATE generation_requests SET status = ?, outcome = ?, model = ?, input_tokens = ?, output_tokens = ?, updated_at = ? WHERE id = ?')
      .bind(status, outcome, extra.model ?? null, extra.inTok ?? null, extra.outTok ?? null, nowIso(), reqId)
      .run();

  const p = state.profile!;
  const { gymCtx, homeCtx } = contexts(env, state);
  const restrictionStamp = () =>
    env.DB.prepare('SELECT COUNT(*) AS n, MAX(updated_at) AS t FROM restrictions WHERE account_id = ?').bind(state.accountId).first<{ n: number; t: string | null }>().then((r) => `${r?.n ?? 0}:${r?.t ?? ''}`);
  const stampBefore = await restrictionStamp();
  const areas = priorityAreas(p.focusAreas);
  const { doseTargets, examine } = planGate({ catalog: catalog.view, gymCtx, homeCtx, profile: p, rejectForTest: opts.rejectForTest });
  try {
    let allow = new Set<string>();
    const result = await composeWithClaude(env, {
      doseTargets,
      goals: p.goals,
      primaryGoal: p.primaryGoal,
      // Only the first three priority areas count, as in the template and Why.
      focusAreas: p.focusAreas.filter((t) => { const a = areaForTarget(t); return a !== null && areas.includes(a); }),
      experience: p.experience,
      yearsTrained: p.yearsTrained,
      daysPerWeek: p.weekdays.length,
      sessionMinutes: p.sessionMinutes,
      defaultSetting: p.defaultSetting,
      restrictionCodes: state.restrictions.filter((r) => r.status === 'active').map((r) => r.code),
      cardio: cardioFor(p),
      reasonCode: state.program && state.program.source !== 'template' ? 'user_request' : 'initial_block',
      trainingSummary: trainingSummary(state),
      templateSuggestion: program.body,
      gymCtx,
      homeCtx,
      catalog: catalog.view,
    }, (raw) => examine(raw, allow).problems, (ids) => { allow = ids; }, async (call) => call === 1 || claimRepairCall(env, state.accountId, reqId));
    const final = examine(result.raw, result.allowlist);
    const repairedNote = result.attempts > 1 ? `;repair:${result.firstIssues.length}` : '';
    if (!final.body) {
      await finish('rejected', `${final.codes.join(',')}${repairedNote}`.slice(0, 480), { model: result.model, inTok: result.inputTokens, outTok: result.outputTokens });
      return { status: 'template', program, reason: 'validation_failed' };
    }
    const checked = { body: final.body };
    // Commit only if inputs did not change while generating (stale output is discarded).
    const fresh = await env.DB.prepare('SELECT revision FROM profiles WHERE account_id = ?').bind(state.accountId).first<{ revision: number }>();
    if ((fresh?.revision ?? 0) !== state.profileRevision || (await restrictionStamp()) !== stampBefore) {
      await finish('rejected', 'stale_inputs', { model: result.model, inTok: result.inputTokens, outTok: result.outputTokens });
      return { status: 'template', program, reason: 'stale_inputs' };
    }
    const saved = await storeProgram(env, state, { ...checked.body, guidanceVersion: GUIDANCE_VERSION }, { source: 'claude', templateId: null, model: result.model, signature, release: catalog.release, startDate: program.startDate });
    if (!saved.stored) {
      // Another request replaced the plan while this one was being designed.
      await finish('rejected', 'stale_inputs:program', { model: result.model, inTok: result.inputTokens, outTok: result.outputTokens });
      return { status: 'template', program: saved.program, reason: 'stale_inputs' };
    }
    const stored = saved.program;
    await finish('succeeded', `ok${repairedNote}`, { model: result.model, inTok: result.inputTokens, outTok: result.outputTokens });
    return { status: 'generated', program: stored, model: result.model };
  } catch (e) {
    const code = e instanceof Error ? e.message : 'error';
    // Timeouts and dropped connections may still have been billed: recorded as uncertain (counted, not retried).
    const uncertain = /timeout|timed out|ECONN|aborted|network|connection/i.test(`${e instanceof Error ? e.name : ''} ${code}`);
    await finish(uncertain ? 'uncertain' : 'failed', code.slice(0, 60));
    return { status: 'template', program, reason: 'provider_error' };
  }
}

/** Compact, non-identifying evidence for block renewal. */
function trainingSummary(state: UserState): Record<string, unknown> | null {
  if (!state.workouts.length) return null;
  const credited = state.workouts.filter((w) => w.status === 'completed' || w.status === 'partial');
  const top = new Map<string, { best: number; sets: number }>();
  for (const s of state.sets) {
    if (s.loadKg === null || s.reps === null) continue;
    const e1rm = s.loadKg * (1 + s.reps / 30);
    const cur = top.get(s.exerciseId) ?? { best: 0, sets: 0 };
    top.set(s.exerciseId, { best: Math.max(cur.best, Math.round(e1rm)), sets: cur.sets + 1 });
  }
  return {
    sessionsLogged: credited.length,
    skipped: state.workouts.filter((w) => w.status === 'skipped').length,
    tooHardCount: state.workouts.filter((w) => w.effort_feedback === 'too_hard').length,
    easyCount: state.workouts.filter((w) => w.effort_feedback === 'easy').length,
    exercises: Object.fromEntries([...top.entries()].slice(0, 20).map(([id, v]) => [id, { estimatedTopKg: v.best, setsLogged: v.sets }])),
    hiddenCount: state.hidden.length,
  };
}

export async function getOverride(env: Env, accountId: string, date: string): Promise<{ data: DayOverride; revision: number }> {
  const row = await env.DB.prepare('SELECT data, revision FROM day_overrides WHERE account_id = ? AND local_date = ?').bind(accountId, date).first<{ data: string; revision: number }>();
  return row ? { data: JSON.parse(row.data) as DayOverride, revision: row.revision } : { data: {}, revision: 0 };
}

/** Whether today's override really changes the planned session, so Undo has something to undo. */
export function isEdited(ov: DayOverride & { trainAnyway?: boolean }, defaultSetting: Setting): boolean {
  return (ov.setting !== undefined && ov.setting !== defaultSetting) || ov.minutesCap != null || ov.readiness === 'lighter' || !!ov.trainAnyway
    || Object.keys(ov.swaps ?? {}).length > 0 || (ov.removed ?? []).length > 0;
}

export function buildForDay(env: Env, state: UserState, catalog: CatalogView, slotIndex: number, week: number, override: DayOverride, date?: string): { built: BuiltWorkout; setting: Setting } | null {
  const p = state.profile!;
  const program = state.program!;
  let setting: Setting = override.setting ?? p.defaultSetting;
  let ctx = planningContext(state, setting);
  if (!ctx) {
    setting = setting === 'gym' ? 'home' : 'gym';
    ctx = planningContext(state, setting);
  }
  if (!ctx) return null;
  // This block's rotated exercises (D-39): stable within a block, derived from history.
  const block = date ? blockPosition(program.startDate, date, program.body.blockWeeks).block : 1;
  const rotation = rotationFor({ program: program.body, startDate: program.startDate, block, slotIndex, ctx, catalog, historyFor: historyLookup(state), experience: p.experience });
  const built = buildWorkout({
    program: program.body,
    slotIndex,
    week,
    today: date,
    ctx,
    catalog,
    historyFor: historyLookup(state),
    bandLevels: { mini: state.equipment[setting]?.bandLevels.mini ?? [], long: state.equipment[setting]?.bandLevels.long ?? [] },
    minutesCap: override.minutesCap ?? null,
    readiness: override.readiness ?? 'normal',
    swaps: override.swaps ?? {},
    removed: new Set(override.removed ?? []),
    experience: p.experience,
    units: p.units,
    rotation,
    pins: pinsFor(state, setting),
    extras: extrasFor(state, setting, program.body.slots[slotIndex % program.body.slots.length]!.slotCode),
  });
  return { built, setting };
}

/**
 * Muscles a finished workout trained. Exercises swapped out before their muscles were saved
 * in the workout fall back to the catalog, retired records included, so retiring one later
 * doesn't take credit away from sets already logged.
 */
export async function trainedFor(env: Env, w: Workout, view: CatalogView) {
  const missing = [...new Set(w.sets.map((s) => s.exerciseId))].filter((id) => !view.get(id) && !w.items.some((i) => i.exerciseId === id || (i.earlierMainTargets ?? {})[id]));
  const extra = missing.length ? await exercisesByIdAnyStatus(env, missing) : new Map();
  return musclesTrained(w.items, w.sets, (id) => {
    const e = view.get(id) ?? extra.get(id);
    return e ? mainTargetsOf(e) : undefined;
  });
}

export function workoutFromRow(row: WorkoutRow, state: UserState): Workout {
  const snap = JSON.parse(row.snapshot) as Workout;
  return {
    ...snap,
    id: row.id,
    status: row.status,
    revision: row.revision,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    oneTap: row.one_tap === 1,
    effortFeedback: (row.effort_feedback as Workout['effortFeedback']) ?? null,
    musclesTrained: [],
    sets: state.sets.filter((s) => s.workoutId === row.id).sort((a, b) => (a.itemKey === b.itemKey ? a.setIndex - b.setIndex : 0)),
  };
}

export function plannedWorkout(state: UserState, date: string, tz: string, slotIndex: number, built: BuiltWorkout, setting: Setting, minutesCap: number | null): Workout {
  return {
    id: `planned:${date}`,
    localDate: date,
    timeZone: tz,
    programId: state.program!.id,
    slotIndex,
    slotCode: built.slotCode,
    title: built.title,
    setting,
    minutesCap,
    status: 'planned',
    revision: 0,
    estimatedMinutes: built.estimatedMinutes,
    items: built.items,
    droppedItems: built.dropped,
    // The chosen time is an upper limit: say so when the full dose needs clearly less, so a short day isn't read as missing work.
    // Over the chosen time: say so plainly rather than let the estimate contradict the setting (final audit 3).
    explanation: minutesCap === null && state.profile && state.profile.sessionMinutes - built.estimatedMinutes >= 10
      ? [...built.explanation, `About ${built.estimatedMinutes} of your ${state.profile.sessionMinutes} min. That’s everything your goal needs today, with no filler.`]
      : minutesCap === null && state.profile && built.estimatedMinutes - state.profile.sessionMinutes >= 3
        ? [...built.explanation, `Takes about ${built.estimatedMinutes} min, a little over your ${state.profile.sessionMinutes}: main lifts need their rests. Tap the time tile to shorten today if you need to.`]
        : built.explanation,
    sets: [],
    startedAt: null,
    finishedAt: null,
    oneTap: false,
    effortFeedback: null,
    musclesTrained: [],
  };
}

/** No approved exercise fits: keep a recorded or active workout visible, otherwise show the gap. */
function noCoverage(base: TodayView, state: UserState): TodayView {
  const active = state.workouts.find((w) => w.status === 'active');
  if (active) return { ...base, state: 'active', workout: workoutFromRow(active, state) };
  return { ...base, state: 'no_coverage' };
}

export async function deriveToday(env: Env, state: UserState, preferredName: string | null, isReviewer: boolean, tzParam: string | null, asOf?: string): Promise<TodayView> {
  const now = todayFor(state, tzParam);
  // asOf: the view as it was on an earlier day (a start made offline before midnight).
  const { tz } = now;
  const date = asOf ?? now.date;
  const base: TodayView = { preferredName, units: state.profile?.units ?? 'metric', localDate: date, timeZone: tz, state: 'needs_onboarding', workout: null, nextTraining: null, reconciliation: null, program: null, checkIn: null, isReviewer, edited: false, extraDay: false, readiness: 'normal' };
  if (!preferredName) return { ...base, state: 'needs_name' };
  if (!state.profile) return base;
  const catalog = await getCatalog(env);
  // Same program "Why this plan?" reads: rebuilt here if its inputs or the template changed,
  // or if it names exercises that are no longer approved. A workout already recorded today
  // keeps its own snapshot, so this never rewrites what the user is doing.
  const ensured = await ensureTemplateProgram(env, state, catalog);
  if (!ensured.program) return state.program ? noCoverage(base, state) : { ...base, state: 'no_coverage' };
  const program = ensured.program;
  const day = resolveDay({ startDate: program.startDate, slotCount: program.body.slots.length, blockWeeks: program.body.blockWeeks }, state.profile.weekdays, historyRecords(state), date);
  const slotTitle = (i: number) => program.body.slots[i % program.body.slots.length]?.title ?? 'Workout';
  // First week of a new block: a brief review of the block just finished.
  const lastBlock = day.block > 1 && day.week === 1 ? (() => {
    const from = addDays(program.startDate, (day.block - 2) * program.body.blockWeeks * 7);
    const to = addDays(from, program.body.blockWeeks * 7);
    const done = state.workouts.filter((w) => w.local_date >= from && w.local_date < to && (w.status === 'completed' || w.status === 'partial')).length;
    const ctx = planningContext(state, state.profile!.defaultSetting);
    const changes = ctx ? blockChanges({ program: program.body, startDate: program.startDate, block: day.block, ctx, catalog: catalog.view, historyFor: historyLookup(state), experience: state.profile!.experience }, (id) => catalog.view.get(id)?.name ?? id) : [];
    return { done, planned: state.profile!.weekdays.length * program.body.blockWeeks, changes: changes.slice(0, 40) };
  })() : null;
  const programInfo = { id: program.id, summary: program.body.summary, week: day.week, blockWeeks: program.body.blockWeeks, source: program.source, block: day.block, lastBlock };
  const counted = new Set(state.workouts.filter((w) => w.status === 'completed' || w.status === 'partial').map((w) => w.local_date));
  const mismatch = scheduleCheckIn({ weekdays: state.profile.weekdays, startDate: program.startDate, today: date, counted });
  base.checkIn = mismatch ? { ...mismatch, profileRevision: state.profileRevision } : null;
  const reconciliation = day.reconciliationDate ? { localDate: day.reconciliationDate, title: slotTitle(day.slotIndex) } : null;
  const row = state.workouts.find((w) => w.local_date === date);
  // Once today's session is recorded, the next training day gets the following slot.
  const todayCounted = row && (row.status === 'completed' || row.status === 'partial');
  const nextSlot = todayCounted ? row.slot_index + 1 : day.slotIndex;
  const nextTraining = day.nextTrainingDate ? { localDate: day.nextTrainingDate, title: slotTitle(nextSlot) } : null;

  // A workout started before midnight keeps its date and stays resumable.
  // One left open longer (never finished) is closed as it stands, so it cannot block every later day (final audit S1).
  const yesterday = addDays(date, -1);
  for (const old of state.workouts.filter((w) => w.status === 'active' && w.local_date < yesterday)) {
    const status = state.sets.some((x) => x.workoutId === old.id) ? 'partial' : 'skipped';
    await env.DB.prepare("UPDATE workouts SET status = ?, finished_at = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND account_id = ? AND status = 'active'")
      .bind(status, nowIso(), nowIso(), old.id, state.accountId).run();
    (old as { status: string }).status = status;
  }
  const carried = state.workouts.find((w) => w.status === 'active' && w.local_date < date);
  if (carried) return { ...base, state: 'active', workout: workoutFromRow(carried, state), program: programInfo, reconciliation: null, nextTraining };
  if (row) {
    const st = row.status === 'active' ? 'active' : row.status === 'skipped' ? 'rest' : 'done';
    const w0 = workoutFromRow(row, state);
    const w = st === 'done' ? { ...w0, musclesTrained: await trainedFor(env, w0, catalog.view) } : w0;
    return { ...base, state: st, workout: w, program: programInfo, reconciliation, nextTraining };
  }
  const ov = await getOverride(env, state.accountId, date);
  // Before the plan's first day nothing is due yet; Train today still works.
  if ((day.kind === 'rest' || (date < program.startDate && program.startDate > todayFor(state).date)) && !ov.data.setting && !ov.data.minutesCap && !(ov.data as { trainAnyway?: boolean }).trainAnyway) {
    return { ...base, state: 'rest', program: programInfo, reconciliation, nextTraining };
  }
  const b = buildForDay(env, state, catalog.view, day.slotIndex, day.week, ov.data, date);
  if (!b) return { ...base, state: 'needs_onboarding' };
  if (b.built.items.length === 0) return { ...base, state: 'no_coverage', program: programInfo, nextTraining };
  return { ...base, state: 'workout', workout: plannedWorkout(state, date, tz, day.slotIndex, b.built, b.setting, ov.data.minutesCap ?? null), program: programInfo, reconciliation, nextTraining, edited: isEdited(ov.data, state.profile!.defaultSetting), extraDay: !!(ov.data as { trainAnyway?: boolean }).trainAnyway, readiness: ov.data.readiness ?? 'normal' };
}
