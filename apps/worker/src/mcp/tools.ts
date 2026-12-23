/**
 * What a connected AI assistant can do (D-45). Reads reuse the app's own routes, so the
 * assistant sees exactly what the app shows. Every change goes through the same checks as the
 * app: approved exercises only, equipment, limits and pain, and the plan rules decide sets and
 * reps. Each change is logged with what undo needs, and Settings lists them with Undo.
 *
 * No Claude call is made here: the assistant's own app does the thinking (A15 holds).
 */
import { Hono } from 'hono';
import { z } from 'zod';
import { Goal, ProfileData, RestrictionCode, Setting, type Exercise, type Restriction, type Target } from '@reprhythm/contracts';
import { AREA_TARGET, CONTROL_NOTE, MAX_EXTRAS_PER_SESSION, PRIORITY_AREAS, areaForTarget, blockPosition, ineligibility, muscleContribution, patternAccepts, priorityAreas, rankedSubstitutes, sessionRepeats, weeklyCeiling, type PriorityArea } from '@reprhythm/planning';
import type { AppEnv, AuthedAccount, Env } from '../env.js';
import { profileRoutes } from '../routes/profile.js';
import { applyLimitsToActive, workoutRoutes } from '../routes/workouts.js';
import { nutritionRoutes } from '../routes/nutrition.js';
import { bodyRoutes } from '../routes/body.js';
import { EXTRA, extrasFor, loadUserState, pinsFor, planningContext, type UserState } from '../state.js';
import { buildForDay, ensureTemplateProgram, previewProgram, todayFor } from '../service.js';
import { planSheet } from '../sheet.js';
import { getCatalog } from '../catalog.js';
import { ApiFailure, errorResponse, newId, nowIso } from '../util.js';
import type { McpCaller } from './oauth.js';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
const AREAS = Object.keys(PRIORITY_AREAS) as [PriorityArea, ...PriorityArea[]];
const LIMIT_CODES = RestrictionCode.options.filter((x) => x !== 'pain_injury') as [string, ...string[]];

const REASON: Record<string, string> = {
  not_prescribable: 'it is not in the approved exercise list',
  wrong_setting: 'it is not done at this place',
  missing_equipment: 'it needs equipment that is not saved for this place',
  hidden: 'the person hid it',
  pain_blocked: 'the person reported pain with it or a similar movement',
  restriction_blocked: 'it conflicts with one of the person’s limits',
  unreviewed_for_restriction: 'it is not yet reviewed as safe for one of the person’s limits',
  excluded: 'it is already used in this session',
};

// ---------- internal calls into the app's own routes ----------

type InternalEnv = Env & { __mcpAccount: AuthedAccount };
const internal = new Hono<AppEnv>();
internal.use('*', async (c, next) => {
  c.set('account', (c.env as InternalEnv).__mcpAccount);
  c.set('requestId', 'mcp');
  await next();
});
internal.route('/me', profileRoutes);
internal.route('/me', workoutRoutes);
internal.route('/me', nutritionRoutes);
internal.route('/me', bodyRoutes);
internal.onError((err, c) => (err instanceof ApiFailure ? errorResponse(c, err) : c.json({ error: { code: 'internal', message: 'Something went wrong.' } }, 500)));

export interface ToolContext {
  env: Env;
  exec: ExecutionContext;
  caller: McpCaller;
  account: AuthedAccount;
}

/** Thrown for a refusal the assistant should read and act on (shown as a tool error, not a protocol error). */
export class ToolRefusal extends Error {}

async function app<T = any>(t: ToolContext, method: string, path: string, body?: unknown): Promise<T> {
  const env: InternalEnv = { ...t.env, __mcpAccount: t.account };
  const res = await internal.request(path, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }, env, t.exec);
  const json = (await res.json().catch(() => null)) as any;
  if (!res.ok) throw new ToolRefusal(json?.error?.message ?? `Request failed (${res.status})`);
  return json as T;
}

async function stateOf(t: ToolContext): Promise<UserState> {
  const s = await loadUserState(t.env, t.account.id);
  if (!s.profile) throw new ToolRefusal('This person hasn’t finished setup in the RepRhythm app yet.');
  return s;
}

async function logChange(t: ToolContext, kind: string, summary: string, undo: unknown): Promise<string> {
  const id = newId('chg_');
  await t.env.DB.prepare('INSERT INTO ai_changes (id, account_id, grant_id, client_name, kind, summary, undo, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, t.account.id, t.caller.grantId, t.caller.clientName, kind, summary.slice(0, 200), JSON.stringify(undo), nowIso()).run();
  return id;
}

const names = (view: { get(id: string): Exercise | undefined }, ids: (string | null)[]) => Object.fromEntries(ids.filter((x): x is string => !!x).map((id) => [id, view.get(id)?.name ?? id]));
const areaList = (focus: readonly Target[]) => priorityAreas(focus).map((a) => ({ area: a, label: PRIORITY_AREAS[a].label }));
const placeName = (s: string) => (s === 'gym' ? 'gym' : 'home');

// ---------- profile writes (schedule, goals) ----------

type ProfilePatch = Partial<Pick<ProfileData, 'weekdays' | 'sessionMinutes' | 'defaultSetting' | 'goals' | 'primaryGoal' | 'focusAreas' | 'experience' | 'weekStartsOn'>>;

/** The saved setup with a patch applied by the app's own rules (goal order, day order), checked but not saved. */
function mergePatch(s: UserState, patch: ProfilePatch): ProfileData {
  const merged = { ...s.profile!, ...patch };
  if (patch.goals && !patch.primaryGoal && !patch.goals.includes(merged.primaryGoal)) merged.primaryGoal = patch.goals[0]!;
  if (patch.primaryGoal && !merged.goals.includes(patch.primaryGoal)) merged.goals = [patch.primaryGoal, ...merged.goals].slice(0, 4);
  merged.weekdays = [...new Set(merged.weekdays)].sort((a, b) => a - b);
  const parsed = ProfileData.safeParse(merged);
  if (!parsed.success) throw new ToolRefusal('That setup isn’t valid: ' + parsed.error.issues.map((i) => i.path.join('.')).join(', '));
  if (!s.equipment[parsed.data.defaultSetting]) throw new ToolRefusal(`No ${placeName(parsed.data.defaultSetting)} equipment is saved. The person adds it in the app first.`);
  return parsed.data;
}

type Sheet = ReturnType<typeof planSheet>;
const doseText = (i: Sheet['sessions'][number]['items'][number]) =>
  `${i.sets} × ${i.durationSeconds ? `${i.durationSeconds}s` : i.repsMin === i.repsMax ? i.repsMin : `${i.repsMin}-${i.repsMax}`}${i.perSide ? ' per side' : ''}${i.rirTarget !== null ? `, ${i.rirTarget} in reserve` : ''}`;

/** What a change would do to the plan, session by session, without saving anything. */
async function previewChange(t: ToolContext, change: (s: UserState) => UserState) {
  const s = await stateOf(t);
  const catalog = await getCatalog(t.env);
  const { program } = await ensureTemplateProgram(t.env, s, catalog);
  const next = change(s);
  const nextProgram = await previewProgram(t.env, next, catalog);
  if (!program || !nextProgram) return { preview: true, saved: false, note: 'No plan can be built with that change: no approved exercise fits.' };
  const before = planSheet(t.env, { ...s, program }, catalog.view);
  const after = planSheet(t.env, { ...next, program: nextProgram }, catalog.view);
  const codes = (x: Sheet) => x.sessions.map((y) => y.slotCode).sort().join();
  if (codes(before) !== codes(after)) {
    return {
      preview: true, saved: false, splitChanges: true,
      sessionsBefore: before.sessions.map((x) => x.title),
      sessionsAfter: after.sessions.map((x) => ({ title: x.title, days: x.weekdays.map((d) => DAYS[d]), minutes: x.minutes, exercises: x.items.map((i) => `${i.name}: ${doseText(i)}`) })),
    };
  }
  const changed = [];
  for (const sa of after.sessions) {
    const sb = before.sessions.find((x) => x.slotCode === sa.slotCode)!;
    const keys = [...new Set([...sb.items.map((i) => i.key), ...sa.items.map((i) => i.key)])];
    const changes = keys.flatMap((k) => {
      const b = sb.items.find((i) => i.key === k);
      const a = sa.items.find((i) => i.key === k);
      const bt = b ? `${b.name}: ${doseText(b)}` : null;
      const at = a ? `${a.name}: ${doseText(a)}` : null;
      return bt === at ? [] : [{ before: bt ?? 'nothing', after: at ?? 'removed' }];
    });
    if (changes.length || sb.minutes !== sa.minutes) changed.push({ session: sa.title, minutesBefore: sb.minutes, minutesAfter: sa.minutes, changes });
  }
  return { preview: true, saved: false, splitChanges: false, changedSessions: changed, ...(changed.length ? {} : { note: 'The plan’s exercises and doses stay the same.' }) };
}

/** Applies fields to the saved setup with the app's own rules, rebuilds the plan, and returns what was there before. */
export async function patchProfile(env: Env, accountId: string, patch: ProfilePatch): Promise<{ before: ProfilePatch; after: ProfilePatch }> {
  const s = await loadUserState(env, accountId);
  if (!s.profile) throw new ToolRefusal('Finish setup in the app first.');
  const parsed = { data: mergePatch(s, patch) };
  const before: ProfilePatch = {};
  const after: ProfilePatch = {};
  for (const k of Object.keys(patch) as (keyof ProfilePatch)[]) {
    (before as Record<string, unknown>)[k] = s.profile[k];
    (after as Record<string, unknown>)[k] = parsed.data[k];
  }
  if (patch.goals || patch.primaryGoal) { before.goals = s.profile.goals; before.primaryGoal = s.profile.primaryGoal; after.goals = parsed.data.goals; after.primaryGoal = parsed.data.primaryGoal; }
  const res = await env.DB.prepare('UPDATE profiles SET revision = revision + 1, data = ?, updated_at = ? WHERE account_id = ? AND revision = ?')
    .bind(JSON.stringify(parsed.data), nowIso(), accountId, s.profileRevision).run();
  if (!res.meta.changes) throw new ToolRefusal('The setup changed at the same moment. Try again.');
  const next = await loadUserState(env, accountId);
  await ensureTemplateProgram(env, next, await getCatalog(env));
  return { before, after };
}

// ---------- undo ----------

type Undo =
  | { type: 'profile'; fields: ProfilePatch }
  | { type: 'pin'; setting: 'gym' | 'home'; slotCode: string; itemKey: string; pattern: string; before: string | null }
  | { type: 'restriction_added'; id: string }
  | { type: 'restriction_resolved'; id: string }
  | { type: 'hidden_added'; exerciseId: string }
  | { type: 'hidden_removed'; exerciseId: string }
  | { type: 'working_weight'; exerciseId: string; before: { loadKg: number; reps: number; setOn: string } | null }
  | { type: 'day'; date: string; before: { setting: 'gym' | 'home'; minutesCap: number | null; readiness: 'normal' | 'lighter' } };

/** Reverses one logged change. Used by the app's Undo button and the assistant's undo tool. */
export async function undoChange(env: Env, exec: ExecutionContext, account: AuthedAccount, changeId: string): Promise<string> {
  const row = await env.DB.prepare('SELECT kind, summary, undo, undone_at FROM ai_changes WHERE id = ? AND account_id = ?').bind(changeId, account.id).first<{ kind: string; summary: string; undo: string; undone_at: string | null }>();
  if (!row) throw new ToolRefusal('Change not found.');
  if (row.undone_at) throw new ToolRefusal('That change was already undone.');
  const u = JSON.parse(row.undo) as Undo;
  const t = { env, exec, account, caller: { accountId: account.id, grantId: '', clientName: 'RepRhythm' } } as ToolContext;
  const db = env.DB;
  switch (u.type) {
    case 'profile':
      await patchProfile(env, account.id, u.fields);
      break;
    case 'pin':
      if (u.before) {
        await db.prepare('INSERT INTO exercise_pins (account_id, slot_code, item_key, pattern, exercise_id, setting, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(account_id, item_key, setting) DO UPDATE SET exercise_id = excluded.exercise_id, slot_code = excluded.slot_code, pattern = excluded.pattern')
          .bind(account.id, u.slotCode, u.itemKey, u.pattern, u.before, u.setting, nowIso()).run();
      } else {
        await db.prepare('DELETE FROM exercise_pins WHERE account_id = ? AND item_key = ? AND setting = ?').bind(account.id, u.itemKey, u.setting).run();
      }
      break;
    case 'working_weight':
      if (u.before) {
        await db.prepare('INSERT INTO working_weights (account_id, exercise_id, load_kg, reps, set_on, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(account_id, exercise_id) DO UPDATE SET load_kg = excluded.load_kg, reps = excluded.reps, set_on = excluded.set_on')
          .bind(account.id, u.exerciseId, u.before.loadKg, u.before.reps, u.before.setOn, nowIso()).run();
      } else {
        await db.prepare('DELETE FROM working_weights WHERE account_id = ? AND exercise_id = ?').bind(account.id, u.exerciseId).run();
      }
      break;
    case 'restriction_added':
      await app(t, 'POST', `/me/restrictions/${encodeURIComponent(u.id)}/resolve`, {});
      break;
    case 'restriction_resolved': {
      const r = await db.prepare('SELECT data FROM restrictions WHERE id = ? AND account_id = ?').bind(u.id, account.id).first<{ data: string }>();
      if (!r) throw new ToolRefusal('That limit no longer exists.');
      const data = { ...(JSON.parse(r.data) as Restriction), status: 'active' as const, resolvedOn: null };
      const stmts = [db.prepare("UPDATE restrictions SET data = ?, status = 'active', updated_at = ? WHERE id = ? AND account_id = ?").bind(JSON.stringify(data), nowIso(), u.id, account.id)];
      if (data.code === 'pain_injury' && data.exerciseId) stmts.push(db.prepare("INSERT INTO hidden_exercises (account_id, exercise_id, reason, created_at) VALUES (?, ?, 'pain', ?) ON CONFLICT(account_id, exercise_id) DO UPDATE SET reason = 'pain'").bind(account.id, data.exerciseId, nowIso()));
      await db.batch(stmts);
      await applyLimitsToActive(env, account.id).catch(() => false);
      break;
    }
    case 'hidden_added':
      await app(t, 'DELETE', `/me/hidden/${encodeURIComponent(u.exerciseId)}`);
      break;
    case 'hidden_removed':
      await app(t, 'POST', '/me/hidden', { exerciseId: u.exerciseId });
      break;
    case 'day': {
      const today = await app(t, 'GET', '/me/today');
      if (today.localDate !== u.date) throw new ToolRefusal('That day has passed, so there is nothing to undo.');
      await app(t, 'POST', `/me/days/${u.date}/adapt`, { ...u.before, expectedRevision: today.workout?.revision ?? 0 });
      break;
    }
  }
  await db.prepare('UPDATE ai_changes SET undone_at = ? WHERE id = ? AND account_id = ?').bind(nowIso(), changeId, account.id).run();
  return row.summary;
}

// ---------- tools ----------

interface ToolDef {
  name: string;
  title: string;
  description: string;
  input: z.ZodType;
  write: boolean;
  run: (t: ToolContext, args: any) => Promise<unknown>;
}

const place = Setting.describe('gym or home');
const Empty = z.object({}).strict();

const tools: ToolDef[] = [
  {
    name: 'get_overview',
    title: 'Overview',
    write: false,
    description: 'The person’s setup: name, age, height, weight, goals, priority areas, experience, training days, session length, usual place, equipment at gym and home, active limits and pain reports, hidden exercises, exercises they chose to keep, and where they are in the plan. Start here.',
    input: Empty,
    run: async (t) => {
      const s = await stateOf(t);
      const p = s.profile!;
      const catalog = await getCatalog(t.env);
      const { view } = catalog;
      const { program } = await ensureTemplateProgram(t.env, s, catalog);
      const today = todayFor(s).date;
      const pos = program ? blockPosition(program.startDate, today < program.startDate ? program.startDate : today, program.body.blockWeeks) : null;
      const slotTitle = (code: string) => program?.body.slots.find((x) => x.slotCode === code)?.title ?? code;
      return {
        name: t.account.preferredName,
        today, timeZone: p.timeZone, units: p.units,
        ageYears: p.ageYears, heightCm: p.heightCm, weightKg: p.weightKg, sexForEnergyEquations: p.equationSex, dailyActivity: p.baselineActivity, startingPoint: p.startingPoint,
        goals: p.goals, mainGoal: p.primaryGoal, priorityAreas: areaList(p.focusAreas), experience: p.experience, yearsTrained: p.yearsTrained,
        trainingDays: p.weekdays.map((d) => DAYS[d]), sessionMinutes: p.sessionMinutes, usualPlace: p.defaultSetting,
        equipment: { gym: s.equipment.gym?.items ?? null, home: s.equipment.home?.items ?? null },
        activeLimits: s.restrictions.filter((r) => r.status === 'active').map((r) => ({ id: r.id, kind: r.code, duration: r.duration, note: r.note, fromDoctor: r.clinicianProvided, exercise: r.exerciseId ? view.get(r.exerciseId)?.name ?? r.exerciseId : null, since: r.startedOn })),
        hiddenExercises: s.hidden.filter((h) => h.reason === 'dislike').map((h) => ({ id: h.exerciseId, name: view.get(h.exerciseId)?.name ?? h.exerciseId })),
        chosenExercises: s.pins.map((x) => ({ session: slotTitle(x.slotCode), slotCode: x.slotCode, itemKey: x.itemKey, place: x.setting, exercise: view.get(x.exerciseId)?.name ?? x.exerciseId, exerciseId: x.exerciseId })),
        plan: program ? { source: program.source, startDate: program.startDate, blockWeeks: program.body.blockWeeks, block: pos?.block, weekOfBlock: pos?.week, lighterWeek: program.body.lighterWeek, sessions: program.body.slots.map((x) => x.title) } : null,
      };
    },
  },
  {
    name: 'get_plan',
    title: 'Weekly plan',
    write: false,
    description: 'The week’s sessions in order, the days each falls on, and every exercise with sets, reps or time, rest, reps-in-reserve target and main muscles. Each exercise has slotCode and key: use them with find_exercises and choose_exercise. Optionally for the other place.',
    input: z.object({ place: place.optional() }).strict(),
    run: async (t, a: { place?: 'gym' | 'home' }) => {
      const r = await app(t, 'GET', `/me/plan/sheet${a.place ? `?setting=${a.place}` : ''}`);
      return {
        startDate: r.startDate, blockWeeks: r.blockWeeks,
        sessions: r.sessions.map((x: any) => ({
          slotCode: x.slotCode, title: x.title, days: x.weekdays.map((d: number) => DAYS[d]), place: x.setting, minutes: x.minutes,
          exercises: x.items.map((i: any) => ({ key: i.key, exerciseId: i.exerciseId, name: i.name, role: i.role, sets: i.sets, reps: i.durationSeconds ? null : `${i.repsMin}-${i.repsMax}${i.perSide ? ' per side' : ''}`, seconds: i.durationSeconds, perSide: i.perSide, restSeconds: i.restSeconds, repsInReserve: i.rirTarget, ...(i.rirTarget === null && !i.durationSeconds && i.notes?.includes(CONTROL_NOTE) ? { effort: 'slow, controlled reps' } : {}), muscles: i.mainTargets })),
        })),
      };
    },
  },
  {
    name: 'get_today',
    title: 'Today',
    write: false,
    description: 'Today: rest day or the workout (exercises, sets, reps, suggested loads, sets already logged), the place, whether it was made lighter or shorter, and the next training day.',
    input: Empty,
    run: async (t) => {
      const v = await app(t, 'GET', '/me/today');
      const w = v.workout;
      return {
        date: v.localDate, state: v.state, readiness: v.readiness,
        workout: w ? { title: w.title, place: w.setting, status: w.status, minutes: w.estimatedMinutes, shortenedTo: w.minutesCap, exercises: w.items.filter((i: any) => i.role !== 'warmup').map((i: any) => ({ key: i.key, name: i.name, sets: i.sets, reps: i.durationSeconds ? null : `${i.repsMin}-${i.repsMax}`, seconds: i.durationSeconds, suggestedKg: i.suggestedLoadKg, suggestedBand: i.suggestedBandLevel, notes: i.notes })), setsLogged: (w.sets ?? []).length, notDone: w.droppedItems } : null,
        next: v.nextTraining,
      };
    },
  },
  {
    name: 'get_history',
    title: 'Workout history',
    write: false,
    description: 'Past workouts, newest first: date, session, place, completed/partial/skipped, exercises done, number of sets, how hard it felt. Page back with before (a date).',
    input: z.object({ limit: z.number().int().min(1).max(30).optional(), before: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).strict(),
    run: async (t, a: { limit?: number; before?: string }) => {
      const q = new URLSearchParams({ limit: String(a.limit ?? 20), ...(a.before ? { before: a.before } : {}) });
      const r = await app(t, 'GET', `/me/history?${q}`);
      return { workouts: r.items.map((w: any) => ({ date: w.localDate, session: w.title, place: w.setting, status: w.status, effort: w.effort, sets: w.setCount, exercises: w.exercises })), olderBefore: r.nextBefore };
    },
  },
  {
    name: 'get_workout_sets',
    title: 'Sets of one day',
    write: false,
    description: 'Every set logged on one date: exercise, reps, weight (kg), band, seconds, reps in reserve.',
    input: z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict(),
    run: async (t, a: { date: string }) => {
      const rows = await t.env.DB.prepare(
        `SELECT s.exercise_id, s.set_index, s.reps, s.load_kg, s.band_level, s.duration_s, s.rir FROM set_logs s JOIN workouts w ON w.id = s.workout_id
          WHERE s.account_id = ? AND w.local_date = ? AND s.deleted_at IS NULL ORDER BY s.logged_at`,
      ).bind(t.account.id, a.date).all<{ exercise_id: string; set_index: number; reps: number | null; load_kg: number | null; band_level: string | null; duration_s: number | null; rir: number | null }>();
      const { view } = await getCatalog(t.env);
      return { date: a.date, sets: rows.results.map((r) => ({ exercise: view.get(r.exercise_id)?.name ?? r.exercise_id, set: r.set_index, reps: r.reps, kg: r.load_kg, band: r.band_level, seconds: r.duration_s, repsInReserve: r.rir })) };
    },
  },
  {
    name: 'get_progress',
    title: 'Progress',
    write: false,
    description: 'Strength trend per exercise (best set per session, estimated 1-rep max), this week’s sets per muscle against the plan (every muscle the plan trains; priority marks every muscle of a priority area), sessions done per week over the last six weeks, and body weight / waist logs. Weeks start on the person’s chosen day (weekStartsOn) and count no days before the plan starts.',
    input: Empty,
    run: async (t) => {
      const [strength, week, consistency, body] = await Promise.all([app(t, 'GET', '/me/strength'), app(t, 'GET', '/me/week'), app(t, 'GET', '/me/consistency'), app(t, 'GET', '/me/body-logs')]);
      const s = await stateOf(t);
      return { weekStartsOn: DAYS[s.profile!.weekStartsOn ?? 0], planStarts: s.program?.startDate ?? null, strength: strength.exercises, thisWeek: week, lastSixWeeks: consistency.weeks, bodyLogs: body };
    },
  },
  {
    name: 'get_nutrition',
    title: 'Food targets',
    write: false,
    description: 'Daily calories, protein, carbs and fat targets, maintenance calories and the goal adjustment, water, and recovery guidance the app gives this person.',
    input: Empty,
    run: async (t) => app(t, 'GET', '/me/nutrition'),
  },
  {
    name: 'find_exercises',
    title: 'Find allowed exercises',
    write: false,
    description: 'Approved exercises this person can do at a place with their equipment and limits. Give slotCode and key from get_plan to get only those that fit that planned movement (what choose_exercise accepts). Filter by muscle (main muscles only, or also secondary with includeSecondary) or by words in the name. Results come in pages: total says how many match, and nextCursor (when truncated) gets the next page. Use this before suggesting exercises.',
    input: z.object({ place: place.optional(), slotCode: z.string().max(40).optional(), key: z.string().max(40).optional(), muscle: z.string().max(40).optional(), includeSecondary: z.boolean().optional(), search: z.string().max(60).optional(), includeNotAllowed: z.boolean().optional(), limit: z.number().int().min(1).max(100).optional(), cursor: z.string().max(10).optional() }).strict(),
    run: async (t, a: { place?: 'gym' | 'home'; slotCode?: string; key?: string; muscle?: string; includeSecondary?: boolean; search?: string; includeNotAllowed?: boolean; limit?: number; cursor?: string }) => {
      const s = await stateOf(t);
      const where = a.place ?? s.profile!.defaultSetting;
      const ctx = planningContext(s, where);
      if (!ctx) throw new ToolRefusal(`No ${where} equipment is saved for this person.`);
      const { view } = await getCatalog(t.env);
      const item = a.key ? s.program?.body.slots.find((x) => x.slotCode === a.slotCode || !a.slotCode)?.items.find((i) => i.key === a.key) : undefined;
      if (a.key && !item) throw new ToolRefusal('That key is not in the current plan. Use get_plan for slotCode and key.');
      const words = (a.search ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const out: unknown[] = [];
      for (const e of view.all()) {
        if (!e.settings.includes(where)) continue;
        if (item && !patternAccepts(where, item.pattern, e)) continue;
        const want = a.muscle?.toLowerCase().replace(/ /g, '_');
        if (want && ![...e.primaryTargets, ...(a.includeSecondary ? e.secondaryTargets : [])].some((m) => m.includes(want))) continue;
        if (words.length && !words.every((w) => e.name.toLowerCase().includes(w))) continue;
        const why = ineligibility(e, ctx);
        if (why && !a.includeNotAllowed) continue;
        out.push({ exerciseId: e.id, name: e.name, allowed: !why, ...(why ? { notAllowedBecause: REASON[why] ?? why } : {}), muscles: e.primaryTargets, alsoWorks: e.secondaryTargets, movement: e.patterns, roles: e.roles, equipment: e.equipment, level: e.level });
      }
      const start = Math.max(0, Number.parseInt(a.cursor ?? '0', 10) || 0);
      const size = a.limit ?? 50;
      const page = out.slice(start, start + size);
      const truncated = start + size < out.length;
      return { place: where, ...(item ? { plannedMovement: item.pattern, plannedMuscles: item.targets } : {}), total: out.length, returned: page.length, truncated, ...(truncated ? { nextCursor: String(start + size) } : {}), exercises: page };
    },
  },
  {
    name: 'choose_exercise',
    title: 'Choose an exercise',
    write: true,
    description: 'Use this exercise for one planned movement from now on (kept through plan rebuilds and block changes). The app accepts it only if it is approved, possible with the equipment at that place, safe with the person’s limits and pain, and trains the same movement. Sets and reps stay with the plan rules. Refusals say why and offer the closest allowed options. Set preview to true to check it without saving.',
    input: z.object({ slotCode: z.string().max(40), key: z.string().max(40), exerciseId: z.string().max(80), place: place.optional(), preview: z.boolean().optional() }).strict(),
    run: async (t, a: { slotCode: string; key: string; exerciseId: string; place?: 'gym' | 'home'; preview?: boolean }) => {
      const s = await stateOf(t);
      const catalog = await getCatalog(t.env);
      const { program } = await ensureTemplateProgram(t.env, s, catalog);
      const slot = program?.body.slots.find((x) => x.slotCode === a.slotCode);
      const item = slot?.items.find((i) => i.key === a.key);
      if (!slot || !item) throw new ToolRefusal('That slotCode/key is not in the current plan. Call get_plan and use its slotCode and key.');
      const where = a.place ?? s.profile!.defaultSetting;
      const ctx = planningContext({ ...s, program: program! }, where);
      if (!ctx) throw new ToolRefusal(`No ${where} equipment is saved for this person.`);
      const e = catalog.view.get(a.exerciseId);
      const current = catalog.view.get(item.gymExerciseId ?? item.homeExerciseId ?? '') ?? null;
      const options = () => current ? rankedSubstitutes({ from: current, role: item.role, ctx: { ...ctx, exclude: new Set(slot.items.map((i) => i.gymExerciseId ?? '').concat(slot.items.map((i) => i.homeExerciseId ?? ''))) }, catalog: catalog.view, limit: 5 }).map((o) => ({ exerciseId: o.exercise.id, name: o.exercise.name })) : [];
      const refuse = (why: string) => { throw new ToolRefusal(JSON.stringify({ accepted: false, reason: why, closestAllowed: options() })); };
      if (!e) return refuse('That exercise is not in RepRhythm’s approved list.');
      const why = ineligibility(e, { ...ctx, hidden: ctx.hidden });
      if (why) return refuse(`Not allowed: ${REASON[why] ?? why}.`);
      if (!patternAccepts(where, item.pattern, e)) return refuse(`It trains a different movement. This spot in “${slot.title}” is for ${item.pattern.replace(/_/g, ' ')} (${item.targets.join(', ')}).`);
      const pinned = pinsFor({ ...s, program: program! }, where);
      const usedElsewhere = slot.items.some((i) => i.key !== item.key && (pinned[i.key] === e.id || i.gymExerciseId === e.id || i.homeExerciseId === e.id));
      if (usedElsewhere) return refuse(`It is already in “${slot.title}”.`);
      const before = s.pins.find((x) => x.itemKey === item.key && x.setting === where)?.exerciseId ?? null;
      if (a.preview) return { accepted: true, preview: true, saved: false, session: slot.title, place: where, exercise: e.name, replaces: before ? catalog.view.get(before)?.name ?? before : current?.name ?? null };
      await t.env.DB.prepare('INSERT INTO exercise_pins (account_id, slot_code, item_key, pattern, exercise_id, setting, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(account_id, item_key, setting) DO UPDATE SET exercise_id = excluded.exercise_id, slot_code = excluded.slot_code, pattern = excluded.pattern, created_at = excluded.created_at')
        .bind(t.account.id, slot.slotCode, item.key, item.pattern, e.id, where, nowIso()).run();
      const change = await logChange(t, 'exercise', `${slot.title}: ${e.name} (${where})`, { type: 'pin', setting: where, slotCode: slot.slotCode, itemKey: item.key, pattern: item.pattern, before } satisfies Undo);
      return { accepted: true, changeId: change, session: slot.title, place: where, exercise: e.name, replaces: before ? catalog.view.get(before)?.name ?? before : current?.name ?? null, note: 'Sets, reps and rest follow the plan rules. The person can undo this in Settings → AI assistants.' };
    },
  },
  {
    name: 'clear_exercise_choice',
    title: 'Clear a chosen exercise',
    write: true,
    description: 'Go back to the plan’s own pick for one planned movement.',
    input: z.object({ key: z.string().max(40), place: place.optional() }).strict(),
    run: async (t, a: { key: string; place?: 'gym' | 'home' }) => {
      const s = await stateOf(t);
      const where = a.place ?? s.profile!.defaultSetting;
      const pin = s.pins.find((x) => x.itemKey === a.key && x.setting === where);
      if (!pin) throw new ToolRefusal('No chosen exercise there.');
      await t.env.DB.prepare('DELETE FROM exercise_pins WHERE account_id = ? AND item_key = ? AND setting = ?').bind(t.account.id, a.key, where).run();
      const { view } = await getCatalog(t.env);
      const change = await logChange(t, 'exercise', `Back to the plan’s pick instead of ${view.get(pin.exerciseId)?.name ?? pin.exerciseId}`, { type: 'pin', setting: where, slotCode: pin.slotCode, itemKey: pin.itemKey, pattern: pin.pattern, before: pin.exerciseId } satisfies Undo);
      return { ok: true, changeId: change };
    },
  },
  {
    name: 'add_extra_exercise',
    title: 'Add an extra exercise to a session',
    write: true,
    description: 'Add one approved accessory exercise (for example a wrist curl for the forearms) to the end of one session, for the places it is possible. At most 2 extras per session. The app refuses it if it is not approved, not possible with the equipment or limits, already in the session, would push a muscle past the plan’s weekly set limit, or would make the session longer than the person’s session length (unless allowLonger). It is dosed by the plan rules as a short finisher (2 sets) and is the first thing dropped when time is short. Use choose_exercise instead to change a planned exercise. Set preview to true to see the result without saving.',
    input: z.object({ slotCode: z.string().max(40), exerciseId: z.string().max(80), place: place.optional(), preview: z.boolean().optional(), allowLonger: z.boolean().optional() }).strict(),
    run: async (t, a: { slotCode: string; exerciseId: string; place?: 'gym' | 'home'; preview?: boolean; allowLonger?: boolean }) => {
      const s = await stateOf(t);
      const catalog = await getCatalog(t.env);
      const { program } = await ensureTemplateProgram(t.env, s, catalog);
      const st: UserState = { ...s, program: program! };
      const slotIndex = program?.body.slots.findIndex((x) => x.slotCode === a.slotCode) ?? -1;
      const slot = program?.body.slots[slotIndex];
      if (!slot) throw new ToolRefusal('That slotCode is not in the current plan. Call get_plan and use its slotCode.');
      const e = catalog.view.get(a.exerciseId);
      const places = (a.place ? [a.place] : (['gym', 'home'] as const).filter((p) => planningContext(st, p))) as ('gym' | 'home')[];
      if (!places.length) throw new ToolRefusal('No equipment is saved for this person.');
      // Closest allowed extras: accessories for the same muscles, not already in this session.
      const others = (where: 'gym' | 'home') => {
        const ctx = planningContext(st, where);
        if (!ctx || !e) return [];
        const inSession = new Set(buildForDay(t.env, st, catalog.view, slotIndex, 1, { setting: where })?.built.items.map((i) => i.exerciseId) ?? []);
        return catalog.view.all().filter((x) => x.id !== e.id && !inSession.has(x.id) && x.roles.includes('accessory') && x.primaryTargets.some((m) => e.primaryTargets.includes(m)) && !ineligibility(x, ctx)).slice(0, 5).map((x) => ({ exerciseId: x.id, name: x.name }));
      };
      const refuse = (why: string, where: 'gym' | 'home' = places[0]!) => { throw new ToolRefusal(JSON.stringify({ accepted: false, reason: why, closestAllowed: others(where) })); };
      if (!e) return refuse('That exercise is not in RepRhythm’s approved list.');
      if (!e.roles.includes('accessory')) {
        // Say where it can go instead: planned movements that accept it, else the priority that adds a slot for it.
        const fits: { slotCode: string; key: string; session: string; replaces: string; place: string }[] = [];
        for (const where of places) {
          const ctx = planningContext(st, where);
          if (!ctx || ineligibility(e, ctx)) continue;
          program!.body.slots.forEach((sl, i) => {
            const b = buildForDay(t.env, st, catalog.view, i, 1, { setting: where });
            for (const it of sl.items) if (patternAccepts(where, it.pattern, e)) fits.push({ slotCode: sl.slotCode, key: it.key, session: sl.title, replaces: b?.built.items.find((x) => x.key === it.key)?.name ?? it.pattern, place: where });
          });
        }
        const area = e.primaryTargets.map((m) => areaForTarget(m)).find((x): x is PriorityArea => !!x && !priorityAreas(s.profile!.focusAreas ?? []).includes(x));
        const next = fits.length
          ? `Use choose_exercise to put it in place of a planned exercise: ${fits.slice(0, 4).map((f) => `${f.session} ${f.key} (now ${f.replaces}, ${f.place})`).join('; ')}.`
          : area
            ? `No planned movement takes it. Add the ${area} priority with update_goals (preview first): the plan rules then give ${area} their own work.`
            : 'No planned movement in this plan takes it.';
        return refuse(`Only accessory exercises can be added as extras; a main lift changes the plan’s balance. ${next}`);
      }
      const p = s.profile!;
      const repeats = sessionRepeats(program!.body.slots.length, p.weekdays.length);
      const priority = new Set(priorityAreas(p.focusAreas ?? []));
      const main = Object.entries(muscleContribution(e)).filter(([, v]) => v === 1).map(([m]) => m as Target);
      const added: { place: string; minutesBefore: number; minutesAfter: number }[] = [];
      const skipped: { place: string; reason: string }[] = [];
      const rows: { where: 'gym' | 'home'; key: string }[] = [];
      for (const where of places) {
        const ctx = planningContext(st, where);
        if (!ctx) { skipped.push({ place: where, reason: 'no equipment saved' }); continue; }
        const why = ineligibility(e, ctx);
        if (why) { skipped.push({ place: where, reason: REASON[why] ?? why }); continue; }
        const now = buildForDay(t.env, st, catalog.view, slotIndex, 1, { setting: where });
        if (!now) { skipped.push({ place: where, reason: 'no session can be built there' }); continue; }
        if (now.built.items.some((i) => i.exerciseId === e.id)) { skipped.push({ place: where, reason: `already in “${slot.title}”` }); continue; }
        const mine = extrasFor(st, where, slot.slotCode);
        if (mine.length >= MAX_EXTRAS_PER_SESSION) { skipped.push({ place: where, reason: `“${slot.title}” already has ${MAX_EXTRAS_PER_SESSION} extras` }); continue; }
        // Weekly direct sets per main muscle, across the whole week at this place, must stay within the plan's ceiling.
        const weekly: Record<string, number> = {};
        for (let i = 0; i < program!.body.slots.length; i++) {
          const b = i === slotIndex ? now : buildForDay(t.env, st, catalog.view, i, 1, { setting: where });
          for (const it of b?.built.items ?? []) {
            const c = catalog.view.get(it.exerciseId);
            if (!c) continue;
            const mc = muscleContribution(c);
            for (const m of main) if (mc[m] === 1) weekly[m] = (weekly[m] ?? 0) + it.sets * (repeats[i] ?? 1);
          }
        }
        const over = main.find((m) => (weekly[m] ?? 0) + 2 * (repeats[slotIndex] ?? 1) > weeklyCeiling(p.experience, m, priority.has(areaForTarget(m)!)));
        if (over) { skipped.push({ place: where, reason: `${over.replace(/_/g, ' ')} would pass the plan’s weekly limit (${weekly[over]} direct sets a week now)` }); continue; }
        const free = [1, 2].map((n) => `${slot.slotCode}.x${n}`).find((k) => !mine.some((x) => x.key === k))!;
        const after = buildForDay(t.env, { ...st, pins: [...st.pins, { slotCode: slot.slotCode, itemKey: free, pattern: EXTRA, exerciseId: e.id, setting: where }] }, catalog.view, slotIndex, 1, { setting: where });
        const minutesAfter = after?.built.estimatedMinutes ?? now.built.estimatedMinutes;
        if (minutesAfter > p.sessionMinutes && !a.allowLonger) { skipped.push({ place: where, reason: `“${slot.title}” would go from ${now.built.estimatedMinutes} to ${minutesAfter} min, past the ${p.sessionMinutes}-min session length (set allowLonger to accept, or raise the session length with update_schedule)` }); continue; }
        added.push({ place: where, minutesBefore: now.built.estimatedMinutes, minutesAfter, ...(minutesAfter > p.sessionMinutes ? { overSessionLength: true } : {}) });
        rows.push({ where, key: free });
      }
      if (!rows.length) return refuse(`Not added: ${skipped.map((x) => `${x.place}: ${x.reason}`).join('; ')}.`);
      const dose = { sets: 2, reps: e.patterns.some((x) => x.startsWith('wrist_')) ? '12-20' : '10-15', restSeconds: 60, repsInReserve: 2 };
      if (a.preview) return { accepted: true, preview: true, saved: false, session: slot.title, exercise: e.name, dose, added, skipped };
      const changes: string[] = [];
      for (const r of rows) {
        await t.env.DB.prepare('INSERT INTO exercise_pins (account_id, slot_code, item_key, pattern, exercise_id, setting, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(account_id, item_key, setting) DO UPDATE SET exercise_id = excluded.exercise_id, slot_code = excluded.slot_code, pattern = excluded.pattern, created_at = excluded.created_at')
          .bind(t.account.id, slot.slotCode, r.key, EXTRA, e.id, r.where, nowIso()).run();
        changes.push(await logChange(t, 'exercise', `${slot.title}: added ${e.name} (${r.where})`, { type: 'pin', setting: r.where, slotCode: slot.slotCode, itemKey: r.key, pattern: EXTRA, before: null } satisfies Undo));
      }
      return { accepted: true, changeIds: changes, session: slot.title, exercise: e.name, dose, added, skipped, note: 'Added at the end of the session; dropped first when time is short. The person can undo this in Settings → AI assistants.' };
    },
  },
  {
    name: 'remove_extra_exercise',
    title: 'Remove an extra exercise',
    write: true,
    description: 'Take an extra exercise added with add_extra_exercise out of a session (both places unless place is given).',
    input: z.object({ slotCode: z.string().max(40), exerciseId: z.string().max(80), place: place.optional() }).strict(),
    run: async (t, a: { slotCode: string; exerciseId: string; place?: 'gym' | 'home' }) => {
      const s = await stateOf(t);
      const found = s.pins.filter((x) => x.pattern === EXTRA && x.slotCode === a.slotCode && x.exerciseId === a.exerciseId && (!a.place || x.setting === a.place));
      if (!found.length) throw new ToolRefusal('That exercise was not added to that session.');
      const { view } = await getCatalog(t.env);
      const changes: string[] = [];
      for (const pin of found) {
        await t.env.DB.prepare('DELETE FROM exercise_pins WHERE account_id = ? AND item_key = ? AND setting = ?').bind(t.account.id, pin.itemKey, pin.setting).run();
        changes.push(await logChange(t, 'exercise', `Removed ${view.get(pin.exerciseId)?.name ?? pin.exerciseId} from ${a.slotCode} (${pin.setting})`, { type: 'pin', setting: pin.setting, slotCode: pin.slotCode, itemKey: pin.itemKey, pattern: EXTRA, before: pin.exerciseId } satisfies Undo));
      }
      return { ok: true, changeIds: changes };
    },
  },
  {
    name: 'set_working_weight',
    title: 'Save a current working weight',
    write: true,
    description: 'Save the weight and reps the person currently uses for an exercise, so the plan suggests the right load from the first session. Used only until they log real sets for that exercise. loadType says how the weight was given: total (everything lifted, bar included), per_side (plates on each side; give barWeightKg for the bar or sled) or per_dumbbell. The app stores dumbbell work per dumbbell and bar work as the total.',
    input: z.object({ exerciseId: z.string().max(80), weightKg: z.number().positive().max(500), reps: z.number().int().min(1).max(30), loadType: z.enum(['total', 'per_side', 'per_dumbbell']).optional(), barWeightKg: z.number().min(0).max(60).optional() }).strict(),
    run: async (t, a: { exerciseId: string; weightKg: number; reps: number; loadType?: 'total' | 'per_side' | 'per_dumbbell'; barWeightKg?: number }) => {
      const s = await stateOf(t);
      const { view } = await getCatalog(t.env);
      const e = view.get(a.exerciseId);
      if (!e) throw new ToolRefusal('That exercise is not in RepRhythm’s approved list. Use find_exercises for its id.');
      if (e.load.type !== 'external_kg' && e.load.type !== 'machine_kg') throw new ToolRefusal(`${e.name} is not loaded with weights (${e.load.type.replace(/_/g, ' ')}), so there is no weight to save.`);
      const kit = e.equipment.flat();
      const dumbbells = e.load.type === 'external_kg' && kit.includes('dumbbell') && !kit.some((k) => k === 'barbell' || k === 'ez_bar' || k === 'smith_machine' || k === 'trap_bar');
      const twoDumbbells = dumbbells && e.execution.laterality !== 'unilateral';
      const bar = a.barWeightKg ?? (kit.includes('ez_bar') ? 10 : kit.includes('barbell') ? 20 : kit.includes('trap_bar') ? 25 : undefined);
      let loadKg: number;
      let how: string;
      const type = a.loadType ?? (dumbbells ? 'per_dumbbell' : 'total');
      if (dumbbells) {
        loadKg = type === 'total' && twoDumbbells ? a.weightKg / 2 : a.weightKg;
        how = 'per dumbbell';
      } else if (type === 'per_side') {
        if (bar === undefined && kit.includes('smith_machine')) throw new ToolRefusal('Smith machine bars differ in weight. Give barWeightKg (ask the person, or use 0 to count plates only), or give the total.');
        loadKg = a.weightKg * 2 + (bar ?? 0);
        how = `total: plates on both sides${bar ? ` plus ${bar} kg for the bar` : ''}`;
      } else {
        loadKg = a.weightKg;
        how = 'total';
      }
      loadKg = Math.round(loadKg * 2) / 2;
      if (loadKg <= 0 || loadKg > 500) throw new ToolRefusal('That weight is out of range.');
      const before = s.workingWeights.find((x) => x.exerciseId === e.id) ?? null;
      const today = todayFor(s).date;
      await t.env.DB.prepare('INSERT INTO working_weights (account_id, exercise_id, load_kg, reps, set_on, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(account_id, exercise_id) DO UPDATE SET load_kg = excluded.load_kg, reps = excluded.reps, set_on = excluded.set_on, created_at = excluded.created_at')
        .bind(t.account.id, e.id, loadKg, a.reps, today, nowIso()).run();
      const change = await logChange(t, 'weight', `${e.name}: ${loadKg} kg × ${a.reps} saved as current weight`, { type: 'working_weight', exerciseId: e.id, before: before ? { loadKg: before.loadKg, reps: before.reps, setOn: before.setOn } : null } satisfies Undo);
      const logged = s.sets.some((x) => x.exerciseId === e.id);
      return { ok: true, changeId: change, exercise: e.name, savedKg: loadKg, savedAs: how, reps: a.reps, note: logged ? 'Sets are already logged for this exercise, so those keep deciding the next load; this saved weight is used only if that history is cleared.' : 'The plan will suggest the next load from this until real sets are logged.' };
    },
  },
  {
    name: 'list_working_weights',
    title: 'Saved working weights',
    write: false,
    description: 'The current weights saved with set_working_weight, and whether logged sets have taken over for each exercise.',
    input: Empty,
    run: async (t) => {
      const s = await stateOf(t);
      const { view } = await getCatalog(t.env);
      return {
        weights: s.workingWeights.map((w) => {
          const e = view.get(w.exerciseId);
          const dumbbells = e && e.equipment.flat().includes('dumbbell') && !e.equipment.flat().some((k) => k === 'barbell' || k === 'ez_bar' || k === 'smith_machine' || k === 'trap_bar');
          return { exerciseId: w.exerciseId, name: e?.name ?? w.exerciseId, kg: w.loadKg, savedAs: dumbbells ? 'per dumbbell' : 'total', reps: w.reps, savedOn: w.setOn, inUse: !s.sets.some((x) => x.exerciseId === w.exerciseId) };
        }),
      };
    },
  },
  {
    name: 'clear_working_weight',
    title: 'Clear a saved working weight',
    write: true,
    description: 'Remove a weight saved with set_working_weight. Logged sets are not touched.',
    input: z.object({ exerciseId: z.string().max(80) }).strict(),
    run: async (t, a: { exerciseId: string }) => {
      const s = await stateOf(t);
      const w = s.workingWeights.find((x) => x.exerciseId === a.exerciseId);
      if (!w) throw new ToolRefusal('No weight is saved for that exercise. Use list_working_weights.');
      await t.env.DB.prepare('DELETE FROM working_weights WHERE account_id = ? AND exercise_id = ?').bind(t.account.id, w.exerciseId).run();
      const { view } = await getCatalog(t.env);
      const change = await logChange(t, 'weight', `${view.get(w.exerciseId)?.name ?? w.exerciseId}: saved weight cleared`, { type: 'working_weight', exerciseId: w.exerciseId, before: { loadKg: w.loadKg, reps: w.reps, setOn: w.setOn } } satisfies Undo);
      return { ok: true, changeId: change };
    },
  },
  {
    name: 'update_schedule',
    title: 'Change days, time or place',
    write: true,
    description: 'Change training days (weekday names), session length in minutes (15-150), usual place (gym/home), or the day the person’s week starts on (weekly counts in get_progress only). The app rebuilds the plan with its rules; fewer days or minutes means less volume, chosen by the rules. Set preview to true to see what would change, session by session, without saving.',
    input: z.object({ trainingDays: z.array(z.enum(DAYS)).min(1).max(7).optional(), sessionMinutes: z.number().int().min(15).max(150).optional(), usualPlace: place.optional(), weekStartsOn: z.enum(DAYS).optional(), preview: z.boolean().optional() }).strict(),
    run: async (t, a: { trainingDays?: (typeof DAYS)[number][]; sessionMinutes?: number; usualPlace?: 'gym' | 'home'; weekStartsOn?: (typeof DAYS)[number]; preview?: boolean }) => {
      const patch: ProfilePatch = {};
      if (a.trainingDays) patch.weekdays = a.trainingDays.map((d) => DAYS.indexOf(d));
      if (a.sessionMinutes) patch.sessionMinutes = a.sessionMinutes;
      if (a.usualPlace) patch.defaultSetting = a.usualPlace;
      if (a.weekStartsOn) patch.weekStartsOn = DAYS.indexOf(a.weekStartsOn);
      if (!Object.keys(patch).length) throw new ToolRefusal('Nothing to change.');
      if (a.preview) return previewChange(t, (s) => ({ ...s, profile: mergePatch(s, patch) }));
      const { before, after } = await patchProfile(t.env, t.account.id, patch);
      const parts = [after.weekdays && `days ${after.weekdays.map((d) => DAYS[d]!.slice(0, 3)).join(', ')}`, after.sessionMinutes && `${after.sessionMinutes} min`, after.defaultSetting && `usually at ${after.defaultSetting}`, after.weekStartsOn != null && `week starts ${DAYS[after.weekStartsOn]}`].filter(Boolean);
      const change = await logChange(t, 'schedule', `Schedule: ${parts.join(' · ')}`, { type: 'profile', fields: before } satisfies Undo);
      return { ok: true, changeId: change, now: parts, tip: 'Call get_plan to see the rebuilt plan.' };
    },
  },
  {
    name: 'update_goals',
    title: 'Change goals or priorities',
    write: true,
    description: `Change the main goal (${Goal.options.join(', ')}), other goals, or up to three priority areas (${AREAS.join(', ')}; first gets room first; ${AREAS.map((a) => `${a} = ${PRIORITY_AREAS[a].targets.join(' + ').replace(/_/g, ' ')}`).join('; ')}). The plan rules set the extra sets for priorities within safe limits. Set preview to true to see what would change without saving.`,
    input: z.object({ mainGoal: Goal.optional(), goals: z.array(Goal).min(1).max(4).optional(), priorityAreas: z.array(z.enum(AREAS)).max(3).optional(), preview: z.boolean().optional() }).strict(),
    run: async (t, a: { mainGoal?: z.infer<typeof Goal>; goals?: z.infer<typeof Goal>[]; priorityAreas?: PriorityArea[]; preview?: boolean }) => {
      const patch: ProfilePatch = {};
      if (a.goals) patch.goals = [...new Set(a.goals)];
      if (a.mainGoal) patch.primaryGoal = a.mainGoal;
      if (a.priorityAreas) patch.focusAreas = [...new Set(a.priorityAreas)].map((x) => AREA_TARGET[x]);
      if (!Object.keys(patch).length) throw new ToolRefusal('Nothing to change.');
      if (a.preview) return previewChange(t, (s) => ({ ...s, profile: mergePatch(s, patch) }));
      const { before, after } = await patchProfile(t.env, t.account.id, patch);
      const parts = [after.primaryGoal && `main goal ${after.primaryGoal.replace('_', ' ')}`, after.focusAreas && `priorities: ${areaList(after.focusAreas).map((x) => x.label).join(', ') || 'none'}`].filter(Boolean);
      const change = await logChange(t, 'goals', `Goals: ${parts.join(' · ')}`, { type: 'profile', fields: before } satisfies Undo);
      return { ok: true, changeId: change, now: parts, tip: 'Call get_plan to see the rebuilt plan.' };
    },
  },
  {
    name: 'report_pain',
    title: 'Report pain with an exercise',
    write: true,
    description: 'The person feels pain with an exercise: it and similar movements stop being used until they say it is better (clear_limit). Today’s workout adapts too. For a medical condition use add_limit. Pain that is sharp or lasting needs a clinician.',
    input: z.object({ exerciseId: z.string().max(80), note: z.string().max(280).optional() }).strict(),
    run: async (t, a: { exerciseId: string; note?: string }) => {
      const s = await stateOf(t);
      const { view } = await getCatalog(t.env);
      const e = view.get(a.exerciseId);
      if (!e) throw new ToolRefusal('Unknown exercise. Use the exerciseId from get_plan or get_today.');
      const id = newId('rst_');
      const r: Restriction = { id, code: 'pain_injury', status: 'active', duration: 'temporary', note: a.note?.trim() || null, clinicianProvided: false, exerciseId: e.id, similarityGroup: e.similarityGroup ?? null, startedOn: todayFor(s).date, resolvedOn: null };
      const now = nowIso();
      await t.env.DB.batch([
        t.env.DB.prepare('INSERT INTO restrictions (id, account_id, data, status, updated_at) VALUES (?, ?, ?, ?, ?)').bind(id, t.account.id, JSON.stringify(r), 'active', now),
        t.env.DB.prepare("INSERT INTO hidden_exercises (account_id, exercise_id, reason, created_at) VALUES (?, ?, 'pain', ?) ON CONFLICT(account_id, exercise_id) DO UPDATE SET reason = 'pain'").bind(t.account.id, e.id, now),
      ]);
      await applyLimitsToActive(t.env, t.account.id).catch(() => false);
      const change = await logChange(t, 'pain', `Pain with ${e.name}: it and similar movements paused`, { type: 'restriction_added', id } satisfies Undo);
      return { ok: true, changeId: change, limitId: id, paused: e.name, tip: 'Call get_plan to see what replaces it.' };
    },
  },
  {
    name: 'add_limit',
    title: 'Add a health limit',
    write: true,
    description: `Add a limit the plan must respect: ${LIMIT_CODES.join(', ')}. The plan avoids exercises that conflict with it, and some limits also keep more reps in reserve on every lift. Set preview to true to see exactly what would change without saving.`,
    input: z.object({ kind: z.enum(LIMIT_CODES), duration: z.enum(['temporary', 'ongoing']), note: z.string().max(280).optional(), fromDoctor: z.boolean().optional(), preview: z.boolean().optional() }).strict(),
    run: async (t, a: { kind: string; duration: 'temporary' | 'ongoing'; note?: string; fromDoctor?: boolean; preview?: boolean }) => {
      if (a.preview) {
        return previewChange(t, (s) => {
          const r: Restriction = { id: 'preview', code: a.kind as Restriction['code'], status: 'active', duration: a.duration, note: null, clinicianProvided: a.fromDoctor ?? false, exerciseId: null, similarityGroup: null, startedOn: todayFor(s).date, resolvedOn: null };
          return { ...s, restrictions: [...s.restrictions, r] };
        });
      }
      const r = await app(t, 'POST', '/me/restrictions', { code: a.kind, duration: a.duration, note: a.note?.trim() || null, clinicianProvided: a.fromDoctor ?? false });
      const change = await logChange(t, 'limit', `Limit added: ${a.kind.replace(/_/g, ' ')}`, { type: 'restriction_added', id: r.restriction.id } satisfies Undo);
      return { ok: true, changeId: change, limitId: r.restriction.id };
    },
  },
  {
    name: 'clear_limit',
    title: 'Clear a limit or pain report',
    write: true,
    description: 'The person says a pain or limit is better: end it (ids from get_overview activeLimits).',
    input: z.object({ limitId: z.string().max(60) }).strict(),
    run: async (t, a: { limitId: string }) => {
      const r = await app(t, 'POST', `/me/restrictions/${encodeURIComponent(a.limitId)}/resolve`, {});
      const change = await logChange(t, 'limit', `Limit cleared: ${r.restriction.code.replace(/_/g, ' ')}`, { type: 'restriction_resolved', id: a.limitId } satisfies Undo);
      return { ok: true, changeId: change };
    },
  },
  {
    name: 'hide_exercise',
    title: 'Never suggest an exercise',
    write: true,
    description: 'The person dislikes an exercise: the plan stops using it.',
    input: z.object({ exerciseId: z.string().max(80) }).strict(),
    run: async (t, a: { exerciseId: string }) => {
      await app(t, 'POST', '/me/hidden', { exerciseId: a.exerciseId });
      const { view } = await getCatalog(t.env);
      const change = await logChange(t, 'hidden', `Hidden: ${view.get(a.exerciseId)?.name ?? a.exerciseId}`, { type: 'hidden_added', exerciseId: a.exerciseId } satisfies Undo);
      return { ok: true, changeId: change };
    },
  },
  {
    name: 'unhide_exercise',
    title: 'Allow a hidden exercise again',
    write: true,
    description: 'Let the plan use an exercise the person hid earlier.',
    input: z.object({ exerciseId: z.string().max(80) }).strict(),
    run: async (t, a: { exerciseId: string }) => {
      await app(t, 'DELETE', `/me/hidden/${encodeURIComponent(a.exerciseId)}`);
      const { view } = await getCatalog(t.env);
      const change = await logChange(t, 'hidden', `Allowed again: ${view.get(a.exerciseId)?.name ?? a.exerciseId}`, { type: 'hidden_removed', exerciseId: a.exerciseId } satisfies Undo);
      return { ok: true, changeId: change };
    },
  },
  {
    name: 'adjust_today',
    title: 'Adjust today',
    write: true,
    description: 'Only today: go lighter (one set fewer, further from failure), shorten to some minutes (the app drops the least important work first), or train at the other place.',
    input: z.object({ lighter: z.boolean().optional(), minutes: z.number().int().min(10).max(180).nullable().optional(), place: place.optional() }).strict(),
    run: async (t, a: { lighter?: boolean; minutes?: number | null; place?: 'gym' | 'home' }) => {
      const v = await app(t, 'GET', '/me/today');
      if (!v.workout) throw new ToolRefusal('There is no workout today.');
      const before = { setting: v.workout.setting, minutesCap: v.workout.minutesCap ?? null, readiness: v.readiness ?? 'normal' };
      const body: Record<string, unknown> = { expectedRevision: v.workout.revision ?? 0 };
      if (a.lighter !== undefined) body.readiness = a.lighter ? 'lighter' : 'normal';
      if (a.minutes !== undefined) body.minutesCap = a.minutes;
      if (a.place) body.setting = a.place;
      const after = await app(t, 'POST', `/me/days/${v.localDate}/adapt`, body);
      const parts = [a.lighter !== undefined && (a.lighter ? 'lighter' : 'normal effort'), a.minutes && `${a.minutes} min`, a.place && `at ${a.place}`].filter(Boolean);
      const change = await logChange(t, 'today', `Today: ${parts.join(' · ')}`, { type: 'day', date: v.localDate, before } satisfies Undo);
      return { ok: true, changeId: change, today: { title: after.workout?.title, minutes: after.workout?.estimatedMinutes, exercises: after.workout?.items.filter((i: any) => i.role !== 'warmup').map((i: any) => `${i.name} ${i.sets}×${i.durationSeconds ? `${i.durationSeconds}s` : `${i.repsMin}-${i.repsMax}`}`) } };
    },
  },
  {
    name: 'list_changes',
    title: 'Changes made by assistants',
    write: false,
    description: 'Recent plan changes made through AI assistants, newest first, with ids for undo_change.',
    input: Empty,
    run: async (t) => {
      const rows = await t.env.DB.prepare('SELECT id, client_name, summary, created_at, undone_at FROM ai_changes WHERE account_id = ? ORDER BY created_at DESC LIMIT 30').bind(t.account.id).all();
      return { changes: rows.results };
    },
  },
  {
    name: 'undo_change',
    title: 'Undo a change',
    write: true,
    description: 'Undo one change made by an assistant (id from list_changes or the change’s changeId).',
    input: z.object({ changeId: z.string().max(60) }).strict(),
    run: async (t, a: { changeId: string }) => ({ ok: true, undone: await undoChange(t.env, t.exec, t.account, a.changeId) }),
  },
];

export const TOOLS = tools;
export const toolByName = new Map(tools.map((x) => [x.name, x]));

export function toolList() {
  return tools.map((x) => ({
    name: x.name,
    title: x.title,
    description: x.description,
    inputSchema: z.toJSONSchema(x.input, { target: 'draft-2020-12' }),
    annotations: { title: x.title, readOnlyHint: !x.write, destructiveHint: false, idempotentHint: !x.write, openWorldHint: false },
  }));
}

/** Used when the person turns the connector on: a short note the assistant gets when it connects. */
export const INSTRUCTIONS = [
  'RepRhythm is this person’s workout app. Its plan rules (research-based, approved exercises only) decide sets, reps and rest.',
  'Start with get_overview and get_plan. Before suggesting exercises, call find_exercises so you only suggest ones the app allows.',
  'To change a planned exercise use choose_exercise; to add a small accessory (for example forearm work) to the end of a session use add_extra_exercise (preview: true shows it without saving).',
  'Before a change that can touch many exercises (add_limit, update_goals, update_schedule), call it with preview: true and show the person what would change.',
  'Changes are checked by the app; a refusal explains why and gives allowed options. Tell the person what changed; each change can be undone in the app (Settings → AI assistants).',
  'Weekdays are named; places are gym or home; weights are kg. Never give medical diagnoses; for sharp or lasting pain, suggest a clinician.',
].join(' ');

export type { Undo };
export { names };
