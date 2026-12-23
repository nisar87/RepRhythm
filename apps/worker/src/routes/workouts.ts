/**
 * Today, day-level adaptations and the workout lifecycle.
 * Routine flows here never call Claude (AI-01).
 */
import { Hono } from 'hono';
import { z } from 'zod';
import { EquipmentId, equipmentSatisfied, LocalDate, Setting, TimeZone, type Restriction, type Workout, type WorkoutItem } from '@reprhythm/contracts';
import { CORRECTION_WINDOW_DAYS, addDays, blockPosition, daysBetween, findSubstitutes, nextDueUtc, rankedSubstitutes, ruleSubstitutes, nextSlotIndex, resolveDay, type PlanningContext } from '@reprhythm/planning';
import type { AppEnv, Env } from '../env.js';
import { getCatalog } from '../catalog.js';
import { historyRecords, loadUserState, planningContext, type DayOverride, type UserState, type WorkoutRow } from '../state.js';
import { recordGaps } from '../gaps.js';
import { buildForDay, deriveToday, ensureTemplateProgram, getOverride, plannedWorkout, todayFor, trainedFor, workoutFromRow } from '../service.js';
import { fail, newId, nowIso, parseBody } from '../util.js';
import { PRIORITY_AREAS, weekStartOf, MAJOR_MUSCLES, isEligible, restrictionCues, isoWeekday, itemSeconds, mainTargetsOf, priorityAreas, sessionEnergyRange, weeklyCoverage } from '@reprhythm/planning';

/** Internal lookups need the day's workout, not the name prompt. */
const INTERNAL_NAME = '_';

export const workoutRoutes = new Hono<AppEnv>();


async function today(env: Env, accountId: string, tz: string | null) {
  let state = await loadUserState(env, accountId);
  const acc = state.account;
  if (tz && state.profile && state.profile.timeZone !== tz) state = await followDeviceZone(env, state, tz);
  return deriveToday(env, state, acc?.preferredName ?? null, acc?.role === 'admin' || acc?.role === 'reviewer', null);
}

/**
 * The profile zone is the one source for "today" (start, record, corrections,
 * reminders). The device reports its zone on every Today load; when it differs
 * (travel, a move, a phone set up abroad) the profile follows it. The zone is not
 * a plan input, so the revision is left alone and no other device gets a conflict.
 * The next reminder is re-timed for the new zone.
 */
async function followDeviceZone(env: Env, state: UserState, tz: string): Promise<UserState> {
  const before = state.profile!.timeZone;
  await env.DB.prepare("UPDATE profiles SET data = json_set(data, '$.timeZone', ?), updated_at = ? WHERE account_id = ? AND json_extract(data, '$.timeZone') IS ?")
    .bind(tz, nowIso(), state.accountId, before).run();
  const r = await env.DB.prepare('SELECT daily, missed_prompt, time FROM reminder_settings WHERE account_id = ?').bind(state.accountId).first<{ daily: number; missed_prompt: number; time: string }>();
  if (r && (r.daily || r.missed_prompt)) {
    await env.DB.prepare('UPDATE reminder_settings SET next_due_at = ?, updated_at = ? WHERE account_id = ?').bind(nextDueUtc(r.time, tz, new Date()).toISOString(), nowIso(), state.accountId).run();
  }
  return { ...state, profile: { ...state.profile!, timeZone: tz } };
}

/** Parses a route's query string with zod; a bad value is a 400, never a 500. */
function parseQuery<T>(c: { req: { query(): Record<string, string> } }, schema: z.ZodType<T>): T {
  const r = schema.safeParse(c.req.query());
  if (!r.success) {
    const first = r.error.issues[0];
    return fail(400, 'invalid_input', first ? `${first.path.map(String).join('.') || 'query'}: ${first.message}` : 'Invalid query');
  }
  return r.data;
}

/** `?tz=` must be an IANA zone the runtime knows (an unknown one would throw a RangeError later). */
const TodayQuery = z.object({ tz: z.union([TimeZone, z.literal('')]).optional() });

workoutRoutes.get('/today', async (c) => {
  const { tz } = parseQuery(c, TodayQuery);
  return c.json(await today(c.env, c.get('account').id, tz || null));
});

/** Exercises already in today's workout, plus any swapped out of it today: never offered again as a replacement. */
function usedToday(items: WorkoutItem[]): Set<string> {
  return new Set(items.flatMap((i) => [i.exerciseId, ...(i.substitutedFrom ? [i.substitutedFrom] : []), ...(i.earlierExerciseIds ?? [])]));
}

/** Planned minutes for the part of a workout that was done (a partial session is not credited in full). */
function plannedDone(s: Workout, logged: Set<string>): number {
  const work = s.items.filter((i) => i.role !== 'warmup');
  const done = work.filter((i) => logged.has(i.key));
  if (!work.length || done.length >= work.length) return s.estimatedMinutes;
  const secs = (xs: WorkoutItem[]) => xs.reduce((n, i) => n + (i.estimatedSeconds ?? 0), 0);
  const share = secs(work) > 0 ? secs(done) / secs(work) : done.length / work.length;
  return Math.round(s.estimatedMinutes * share);
}

/**
 * A workout still in progress from an earlier day (training past midnight) is the one the day
 * routes act on: the app asks with today's date, the workout belongs to yesterday (audit B1).
 */
function activeDay(state: UserState, date: string): string {
  const { date: t } = todayFor(state);
  const carried = state.workouts.find((w) => w.status === 'active' && w.local_date < t);
  return carried && (date === t || date === carried.local_date) ? carried.local_date : date;
}

function assertDate(date: string, state: UserState, allowPastDays = 0): void {
  if (!LocalDate.safeParse(date).success) fail(400, 'invalid_input', 'Bad date');
  // The carried workout's own day may still be changed.
  if (state.workouts.some((w) => w.status === 'active' && w.local_date === date)) allowPastDays = Math.max(allowPastDays, 2);
  const { date: t } = todayFor(state);
  const diff = daysBetween(date, t);
  if (diff < 0 || diff > allowPastDays) fail(400, 'invalid_input', 'That day can’t be changed here');
}

async function saveOverride(env: Env, accountId: string, date: string, data: DayOverride, expectedRevision: number): Promise<void> {
  const now = nowIso();
  const res =
    expectedRevision === 0
      ? await env.DB.prepare('INSERT INTO day_overrides (account_id, local_date, data, revision, updated_at) VALUES (?, ?, ?, 1, ?) ON CONFLICT DO NOTHING').bind(accountId, date, JSON.stringify(data), now).run()
      : await env.DB.prepare('UPDATE day_overrides SET data = ?, revision = revision + 1, updated_at = ? WHERE account_id = ? AND local_date = ? AND revision = ?').bind(JSON.stringify(data), now, accountId, date, expectedRevision).run();
  if (!res.meta.changes) fail(409, 'revision_conflict', 'Today changed on another device. Reloading…');
}

function activeRow(state: UserState, date: string): WorkoutRow | undefined {
  return state.workouts.find((w) => w.local_date === date && w.status === 'active');
}

/** Rebuilds only the items of an active workout that have no recorded sets. */
async function rebuildActive(env: Env, state: UserState, row: WorkoutRow, override: DayOverride, expectedRevision: number): Promise<void> {
  const catalog = await getCatalog(env);
  const current = workoutFromRow(row, state);
  const logged = new Set(current.sets.map((s) => s.itemKey));
  const week = blockPosition(state.program!.startDate, row.local_date, state.program!.body.blockWeeks).week;
  const b = buildForDay(env, state, catalog.view, row.slot_index, week, override, row.local_date);
  if (!b) fail(400, 'invalid_input', 'No equipment saved for that setting');
  const rebuilt = new Map(b!.built.items.map((i) => [i.key, i]));
  const moved = b!.setting !== current.setting;
  const done = (key: string) => current.sets.filter((x) => x.itemKey === key).length;
  const items: WorkoutItem[] = [];
  const place = (s: 'gym' | 'home') => (s === 'home' ? 'home' : 'the gym');
  const MOVED = 'the rest continue at';
  // A replaced exercise stays recognised, so a set logged against it offline is accepted and named right.
  const carry = (from: WorkoutItem, to: WorkoutItem): WorkoutItem => to.exerciseId === from.exerciseId ? to : {
    ...to,
    earlierExerciseIds: [...new Set([...from.earlierExerciseIds, from.exerciseId, ...to.earlierExerciseIds])],
    earlierNames: { ...from.earlierNames, ...to.earlierNames, [from.exerciseId]: from.name },
  };
  const baseKey = (key: string) => key.replace(/[hg]+$/, '');
  // Whether an exercise can be done with the new place's kit.
  const kit = moved ? planningContext(state, b!.setting)?.inventory : null;
  const fitsHere = (id: string) => { const e = catalog.view.get(id); return !kit || !e || equipmentSatisfied(e.equipment, kit); };
  for (const it of current.items) {
    const bk = baseKey(it.key);
    if (bk !== it.key) {
      // The rest of a split exercise.
      if (logged.has(it.key)) { items.push(it); continue; }
      const head = current.items.find((x) => x.key === bk);
      const base = rebuilt.get(bk);
      // Back at the place it started: the rest merges into the first part (below).
      if (head && base && base.exerciseId === head.exerciseId) continue;
      if (base) items.push(carry(it, { ...base, key: it.key, sets: it.sets, notes: [`The last ${it.sets} ${it.sets === 1 ? 'set' : 'sets'} of ${head?.name ?? base.name}, at ${place(b!.setting)}.`, ...base.notes] }));
      continue;
    }
    const next = rebuilt.get(it.key);
    if (!logged.has(it.key)) {
      if (next) items.push(carry(it, next));
      continue;
    }
    const n = done(it.key);
    const rest = current.items.find((x) => x.key !== it.key && baseKey(x.key) === it.key);
    if (rest && !logged.has(rest.key) && next && next.exerciseId === it.exerciseId) {
      // Switched back (or Undo): the exercise is whole again.
      items.push({ ...it, sets: it.sets + rest.sets, notes: it.notes.filter((x) => !x.includes(MOVED)) });
      continue;
    }
    // Moving place mid-exercise (gym too busy, finish at home): the sets already done stay with the
    // exercise they were done on, and the rest continue on the new place's version (same key + "h"/"g").
    if (moved && !rest && n < it.sets && next && next.exerciseId !== it.exerciseId) {
      items.push({ ...it, sets: n, notes: [...it.notes.filter((x) => !x.includes(MOVED)), `${n} of ${it.sets} sets done at ${place(current.setting)}; ${MOVED} ${place(b!.setting)}.`] });
      items.push(carry(it, { ...next, key: `${it.key}${b!.setting === 'home' ? 'h' : 'g'}`, sets: it.sets - n, notes: [`The last ${it.sets - n} ${it.sets - n === 1 ? 'set' : 'sets'} of ${it.name}, at ${place(b!.setting)}.`, ...next.notes] }));
    } else if (!rest && next && next.exerciseId === it.exerciseId && it.notes.some((x) => x.includes(MOVED))) {
      // Back where its remaining sets can be done again.
      items.push({ ...it, sets: Math.max(it.sets, next.sets), notes: it.notes.filter((x) => !x.includes(MOVED)) });
    } else if (moved && !rest && n < it.sets && !next && !fitsHere(it.exerciseId)) {
      // Nothing like it at the new place: the sets done stay, the rest is left out (UX audit B1).
      items.push({ ...it, sets: n, notes: [...it.notes.filter((x) => !x.includes(MOVED)), `${n} of ${it.sets} sets done at ${place(current.setting)}; ${MOVED} ${place(b!.setting)} with the next exercise.`] });
    } else items.push(it);
  }
  // Exercises the earlier place couldn't do come back when this place can (audit B2).
  // Each goes back where the plan has it: after the exercise that comes before it in the new build.
  b!.built.items.forEach((bi, idx) => {
    if (items.some((x) => baseKey(x.key) === bi.key) || logged.has(bi.key)) return;
    const prev = b!.built.items.slice(0, idx).map((x) => x.key).reverse().find((k) => items.some((x) => baseKey(x.key) === k));
    const at = prev ? items.map((x) => baseKey(x.key)).lastIndexOf(prev) + 1 : 0;
    items.splice(at, 0, bi);
  });
  // Time still to go: the sets not done yet, plus a few minutes to settle in.
  const left = items.reduce((t, i) => t + (i.estimatedSeconds * Math.max(0, i.sets - done(i.key))) / Math.max(1, i.sets), 0);
  const snapshot: Workout = { ...current, setting: b!.setting, minutesCap: override.minutesCap ?? null, items, droppedItems: b!.built.dropped.filter((d) => !logged.has(d.key) && !items.some((x) => x.key === d.key)), explanation: b!.built.explanation, estimatedMinutes: current.sets.length ? Math.max(5, Math.round(left / 60) + 3) : b!.built.estimatedMinutes, sets: [] };
  await updateSnapshot(env, state.accountId, row.id, snapshot, expectedRevision);
}

/**
 * After limits change: an active workout's exercises that haven't been started
 * and no longer fit the limits are rebuilt (a fitting swap, or left out with a
 * reason). Exercises with logged sets stay as they were. Returns true if changed.
 */
export async function applyLimitsToActive(env: Env, accountId: string): Promise<boolean> {
  const state = await loadUserState(env, accountId);
  const row = state.workouts.find((w) => w.status === 'active');
  if (!row || !state.program) return false;
  const catalog = await getCatalog(env);
  const current = workoutFromRow(row, state);
  const ctx = planningContext(state, current.setting);
  if (!ctx) return false;
  const logged = new Set(current.sets.map((x) => x.itemKey));
  const fits = (id: string) => { const e = catalog.view.get(id); return !!e && isEligible(e, ctx); };
  if (current.items.every((i) => logged.has(i.key) || fits(i.exerciseId))) return false;
  // Item by item, so nothing disappears: each unstarted exercise that no longer fits gets the best
  // fitting swap for its role, or is left out with a reason. The program may have changed shape
  // (new days), so this never rebuilds the session from it.
  const inWorkout = new Set(current.items.map((i) => i.exerciseId));
  const items: WorkoutItem[] = [];
  const dropped = [...current.droppedItems];
  for (const it of current.items) {
    if (logged.has(it.key) || fits(it.exerciseId)) { items.push(it); continue; }
    const from = catalog.view.get(it.exerciseId);
    const best = from ? rankedSubstitutes({ from, role: it.role, ctx: { ...ctx, exclude: inWorkout }, catalog: catalog.view, limit: 1 })[0] : undefined;
    if (best) {
      inWorkout.add(best.exercise.id);
      items.push(swappedItem(it, best.exercise, 'Swapped in after your setup changed. Choose a weight that leaves about 2 reps in reserve.', ctx.restrictions));
    } else {
      dropped.push({ key: it.key, name: it.name, reason: 'Doesn’t fit your updated limits or equipment' });
    }
  }
  const snapshot: Workout = { ...current, items, droppedItems: dropped, estimatedMinutes: Math.max(5, Math.round(items.reduce((s, i) => s + i.estimatedSeconds, 0) / 60) + 5), sets: [] };
  await updateSnapshot(env, state.accountId, row.id, snapshot, row.revision);
  return true;
}

async function updateSnapshot(env: Env, accountId: string, workoutId: string, snapshot: Workout, expectedRevision: number) {
  const { sets: _s, ...rest } = snapshot;
  void _s;
  const res = await env.DB.prepare('UPDATE workouts SET snapshot = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND account_id = ? AND revision = ?').bind(JSON.stringify(rest), nowIso(), workoutId, accountId, expectedRevision).run();
  if (!res.meta.changes) fail(409, 'revision_conflict', 'This workout changed on another device. Reloading…');
}

const AdaptBody = z.object({
  setting: Setting.optional(),
  minutesCap: z.number().int().min(10).max(180).nullable().optional(),
  readiness: z.enum(['normal', 'lighter']).optional(),
  trainAnyway: z.boolean().optional(),
  expectedRevision: z.number().int().min(0),
});

workoutRoutes.post('/days/:date/adapt', async (c) => {
  const body = await parseBody(c, AdaptBody);
  const dateParam = c.req.param('date');
  const acc = c.get('account');
  const state = await loadUserState(c.env, acc.id);
  const date = activeDay(state, dateParam);
  assertDate(date, state);
  const ov = await getOverride(c.env, acc.id, date);
  const next: DayOverride & { trainAnyway?: boolean } = { ...ov.data };
  if (body.setting) {
    if (!state.equipment[body.setting]) fail(400, 'invalid_input', `Add your ${body.setting} equipment in Profile first`);
    next.setting = body.setting;
    next.swaps = {}; // swaps were chosen for the other setting
  }
  if (body.minutesCap !== undefined) next.minutesCap = body.minutesCap;
  if (body.readiness) next.readiness = body.readiness;
  if (body.trainAnyway !== undefined) next.trainAnyway = body.trainAnyway;
  const row = activeRow(state, date);
  if (row) {
    await rebuildActive(c.env, state, row, next, body.expectedRevision);
    await c.env.DB.prepare('INSERT INTO day_overrides (account_id, local_date, data, revision, updated_at) VALUES (?, ?, ?, 1, ?) ON CONFLICT(account_id, local_date) DO UPDATE SET data = excluded.data, revision = revision + 1, updated_at = excluded.updated_at').bind(acc.id, date, JSON.stringify(next), nowIso()).run();
  } else {
    await saveOverride(c.env, acc.id, date, next, ov.revision);
  }
  const view = await today(c.env, acc.id, null);
  if (body.setting && view.workout) c.executionCtx.waitUntil(noteGaps(c.env, state, view.workout.slotIndex, date).catch(() => undefined));
  return c.json(view);
});

/** Undo today's adaptations while no work is recorded. */
workoutRoutes.post('/days/:date/reset', async (c) => {
  const dateParam = c.req.param('date');
  const acc = c.get('account');
  const state = await loadUserState(c.env, acc.id);
  const date = activeDay(state, dateParam);
  assertDate(date, state);
  // A day started by mistake, or skipped by mistake, can be put back while nothing is logged (audit B4/B5).
  const rows = state.workouts.filter((w) => w.local_date === date);
  if (rows.some((w) => (w.status !== 'active' && w.status !== 'skipped') || workoutFromRow(w, state).sets.length > 0)) fail(409, 'revision_conflict', 'This workout has sets logged, so it can’t be undone');
  for (const w of rows) {
    // Removed sets go with it; a live set (logged meanwhile on another phone) keeps the workout.
    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM set_logs WHERE workout_id = ? AND account_id = ? AND deleted_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM set_logs s2 WHERE s2.workout_id = ? AND s2.deleted_at IS NULL)').bind(w.id, acc.id, w.id),
      c.env.DB.prepare("DELETE FROM workouts WHERE id = ? AND account_id = ? AND status IN ('active', 'skipped') AND NOT EXISTS (SELECT 1 FROM set_logs WHERE workout_id = workouts.id)").bind(w.id, acc.id),
    ]);
  }
  await c.env.DB.prepare('DELETE FROM day_overrides WHERE account_id = ? AND local_date = ?').bind(acc.id, date).run();
  return c.json(await today(c.env, acc.id, null));
});

function currentWorkout(state: UserState, view: Awaited<ReturnType<typeof deriveToday>>): Workout {
  if (!view.workout) fail(409, 'invalid_input', 'No workout today');
  return view.workout!;
}

async function contextFor(env: Env, state: UserState, setting: 'gym' | 'home'): Promise<PlanningContext> {
  const ctx = planningContext(state, setting);
  if (!ctx) fail(400, 'invalid_input', 'No equipment saved for that setting');
  return ctx!;
}

function exercisePreview(e: import('@reprhythm/contracts').Exercise) {
  return { id: e.id, name: e.name, level: e.level, setup: e.instructions.setup, cues: e.instructions.cues, pose: e.media.pose ?? null, alt: e.media.alt ?? null, status: e.review.status, equipment: e.equipment };
}

const ItemKeyParam = z.string().min(1).max(40);
const SwapOptionsQuery = z.object({ itemKey: ItemKeyParam, missing: z.string().max(400).optional(), busy: z.enum(['1']).optional() });

workoutRoutes.get('/days/:date/swap-options', async (c) => {
  const dateParam = c.req.param('date');
  const { itemKey, missing: missingRaw, busy } = parseQuery(c, SwapOptionsQuery);
  const acc = c.get('account');
  const state = await loadUserState(c.env, acc.id);
  const date = activeDay(state, dateParam);
  const view = await deriveToday(c.env, state, INTERNAL_NAME, false, null);
  const w = currentWorkout(state, { ...view, state: view.state });
  if (w.localDate !== date) fail(400, 'invalid_input', 'Only today can be swapped');
  const item = w.items.find((i) => i.key === itemKey);
  if (!item) fail(404, 'not_found', 'Exercise not in this workout');
  const catalog = await getCatalog(c.env);
  const from = catalog.view.get(item!.exerciseId);
  if (!from) fail(404, 'not_found', 'Exercise not found');
  const ctx = await contextFor(c.env, state, w.setting);
  const uses = usedEquipment(from!, ctx.inventory);
  const missing = new Set((missingRaw ?? '').split(',').filter((x) => uses.includes(x as EquipmentId)));
  const inventory = missing.size ? new Set([...ctx.inventory].filter((x) => !missing.has(x))) : ctx.inventory;
  // Busy or broken today: not the same machine with another grip (UX audit B4).
  const station = new Set(uses.filter((x) => !['dumbbell', 'flat_bench', 'adjustable_bench', 'mini_loop_band', 'long_loop_band', 'tube_band_handles', 'chair'].includes(x)));
  const all = rankedSubstitutes({ from: from!, role: item!.role, ctx: { ...ctx, inventory, exclude: usedToday(w.items) }, catalog: catalog.view, limit: busy && station.size ? 12 : 4 });
  const options = (busy && station.size ? all.filter((o) => !usedEquipment(o.exercise, inventory).some((x) => station.has(x))) : all).slice(0, 4);
  return c.json({ itemKey, setting: w.setting, uses, options: options.map((o) => ({ ...exercisePreview(o.exercise), why: o.why })) });
});

/** Equipment from the user's kit this exercise relies on (bodyweight and the floor don't count). */
function usedEquipment(e: import('@reprhythm/contracts').Exercise, inventory: ReadonlySet<string>): EquipmentId[] {
  const free = new Set(['bodyweight', 'floor_mat', 'wall']);
  return [...new Set(e.equipment.flatMap((g) => g.filter((x) => !free.has(x) && inventory.has(x))))];
}

const SwapBody = z.object({
  itemKey: z.string().max(40),
  exerciseId: z.string().max(80),
  expectedRevision: z.number().int().min(0),
  /** "I don't have this": remove these from today's place for good. */
  removeEquipment: z.array(EquipmentId).max(10).optional(),
});

/** The item with another exercise in its place: same slot, sets and reps; load starts fresh. */
export function swappedItem(item: WorkoutItem, to: import('@reprhythm/contracts').Exercise, note: string, restrictions: readonly Restriction[] = []): WorkoutItem {
  // The dose follows the exercise actually done: a hold swapped in for reps gets 45 seconds, and the reverse 10-15 reps.
  const timed = to.execution.mode === 'timed';
  const flip = item.role !== 'conditioning' && timed !== (item.durationSeconds !== null);
  const dose = !flip ? {}
    : timed ? { repsMin: null, repsMax: null, durationSeconds: 45, rirTarget: null }
    : { repsMin: 10, repsMax: 15, durationSeconds: null, rirTarget: Math.max(2, item.rirTarget ?? 2) };
  const msg = timed ? note.replace(/Choose a weight that leaves about 2 reps in reserve\./, 'Hold steady, breathing normally, for the time shown.') : note;
  return {
    ...item,
    ...dose,
    exerciseId: to.id,
    exerciseVersion: to.version,
    name: to.name,
    loadType: to.load.type,
    suggestedLoadKg: null,
    suggestedBandLevel: null,
    // The limit's cues (breathing, range) apply to the swapped-in exercise too (final audit H2).
    notes: [msg, ...restrictionCues(to, restrictions)],
    setup: to.instructions.setup,
    cues: to.instructions.cues,
    pose: to.media.pose ?? null,
    alt: to.media.alt ?? null,
    youtubeUrl: to.media.youtube?.reviewed ? to.media.youtube.url : null,
    substitutedFrom: item.exerciseId,
    earlierMainTargets: { ...(item.earlierMainTargets ?? {}), [item.exerciseId]: item.mainTargets ?? [] },
    earlierNames: { ...(item.earlierNames ?? {}), [item.exerciseId]: item.name },
    earlierExerciseIds: [...new Set([...(item.earlierExerciseIds ?? []), ...(item.substitutedFrom ? [item.substitutedFrom] : []), item.exerciseId])],
    estimatedSeconds: itemSeconds(to, { ...item, ...dose }),
    targets: to.primaryTargets,
    mainTargets: mainTargetsOf(to),
    };
}

async function applySwap(env: Env, state: UserState, date: string, itemKey: string, exerciseId: string, expectedRevision: number, sets?: number) {
  const catalog = await getCatalog(env);
  const view = await deriveToday(env, state, INTERNAL_NAME, false, null);
  const w = currentWorkout(state, view);
  const item = w.items.find((i) => i.key === itemKey);
  if (!item) fail(404, 'not_found', 'Exercise not in this workout');
  const ctx = await contextFor(env, state, w.setting);
  const from = catalog.view.get(item!.exerciseId)!;
  // Offered lists come from the pre-decided ranking, or the rules when none of it fits today: accept either.
  const q = { from, role: item!.role, ctx: { ...ctx, exclude: usedToday(w.items) }, catalog: catalog.view, limit: 20 };
  const allowed = [...findSubstitutes(q), ...ruleSubstitutes(q)];
  if (!allowed.some((e) => e.id === exerciseId)) fail(400, 'invalid_input', 'That exercise isn’t a suitable swap here');
  const row = activeRow(state, date);
  if (row) {
    const to = catalog.view.get(exerciseId)!;
    const replaced = { ...swappedItem(item!, to, 'Swapped in today. Choose a weight that leaves about 2 reps in reserve.', ctx.restrictions), ...(sets ? { sets } : {}) };
    const snapshot = { ...w, items: w.items.map((i) => (i.key === itemKey ? replaced : i)) };
    snapshot.estimatedMinutes = Math.max(5, Math.round(snapshot.items.reduce((s, i) => s + i.estimatedSeconds, 0) / 60) + 5);
    await updateSnapshot(env, state.accountId, row.id, snapshot, expectedRevision);
  } else {
    const ov = await getOverride(env, state.accountId, date);
    await saveOverride(env, state.accountId, date, { ...ov.data, swaps: { ...(ov.data.swaps ?? {}), [itemKey]: exerciseId } }, ov.revision);
  }
}

workoutRoutes.post('/days/:date/swap', async (c) => {
  const body = await parseBody(c, SwapBody);
  const dateParam = c.req.param('date');
  const acc = c.get('account');
  const state = await loadUserState(c.env, acc.id);
  const date = activeDay(state, dateParam);
  assertDate(date, state);
  let st = state;
  let restore: (() => Promise<void>) | null = null;
  if (body.removeEquipment?.length) {
    const view = await deriveToday(c.env, state, INTERNAL_NAME, false, null);
    const w = currentWorkout(state, view);
    const eq = state.equipment[w.setting];
    if (eq) {
      // A refused swap must not leave the kit changed (final audit 5).
      restore = async () => {
        await c.env.DB.prepare('UPDATE equipment_settings SET data = ?, updated_at = ? WHERE account_id = ? AND setting = ?')
          .bind(JSON.stringify(eq), nowIso(), acc.id, w.setting).run();
        await ensureTemplateProgram(c.env, await loadUserState(c.env, acc.id), await getCatalog(c.env));
      };
      const items = eq.items.filter((x) => !body.removeEquipment!.includes(x));
      if (items.length === 0) items.push('bodyweight');
      await c.env.DB.prepare('UPDATE equipment_settings SET data = ?, updated_at = ? WHERE account_id = ? AND setting = ?')
        .bind(JSON.stringify({ ...eq, items }), nowIso(), acc.id, w.setting).run();
      st = await loadUserState(c.env, acc.id);
      await ensureTemplateProgram(c.env, st, await getCatalog(c.env));
      st = await loadUserState(c.env, acc.id);
    }
  }
  try {
    await applySwap(c.env, st, date, body.itemKey, body.exerciseId, body.expectedRevision);
  } catch (e) {
    if (restore) await restore();
    throw e;
  }
  return c.json(await today(c.env, acc.id, null));
});

const PainBody = z.object({
  itemKey: z.string().max(40),
  action: z.enum(['replace', 'remove']),
  replacementId: z.string().max(80).optional(),
  expectedRevision: z.number().int().min(0),
});

/**
 * "This hurts": stop the exercise now, block it and its similarity group until
 * the user resolves the restriction, then replace or remove. Not a dislike and
 * not a missed set.
 */
workoutRoutes.post('/days/:date/pain', async (c) => {
  const body = await parseBody(c, PainBody);
  const dateParam = c.req.param('date');
  const acc = c.get('account');
  let state = await loadUserState(c.env, acc.id);
  const date = activeDay(state, dateParam);
  assertDate(date, state);
  const catalog = await getCatalog(c.env);
  const view = await deriveToday(c.env, state, INTERNAL_NAME, false, null);
  const w = currentWorkout(state, view);
  const item = w.items.find((i) => i.key === body.itemKey);
  if (!item) fail(404, 'not_found', 'Exercise not in this workout');
  const ex = catalog.view.get(item!.exerciseId);
  const now = nowIso();
  const wasHidden = !!(await c.env.DB.prepare('SELECT 1 AS x FROM hidden_exercises WHERE account_id = ? AND exercise_id = ?').bind(acc.id, item!.exerciseId).first());
  const r: Restriction = { id: newId('rst_'), code: 'pain_injury', status: 'active', duration: 'temporary', note: null, clinicianProvided: false, exerciseId: item!.exerciseId, similarityGroup: ex?.similarityGroup ?? null, startedOn: date, resolvedOn: null };
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO restrictions (id, account_id, data, status, updated_at) VALUES (?, ?, ?, ?, ?)').bind(r.id, acc.id, JSON.stringify(r), 'active', now),
    c.env.DB.prepare("INSERT INTO hidden_exercises (account_id, exercise_id, reason, created_at) VALUES (?, ?, 'pain', ?) ON CONFLICT(account_id, exercise_id) DO UPDATE SET reason = 'pain'").bind(acc.id, item!.exerciseId, now),
  ]);
  state = await loadUserState(c.env, acc.id);
  const row = activeRow(state, date);
  if (body.action === 'replace' && body.replacementId) {
    try {
      // The replacement does the sets still to go: the sore exercise was cut to the sets done on it (UX audit B2).
      const doneOn = row ? workoutFromRow(row, state).sets.filter((s) => s.itemKey === body.itemKey).length : 0;
      await applySwap(c.env, state, date, body.itemKey, body.replacementId, body.expectedRevision, doneOn ? Math.max(1, item!.sets - doneOn) : undefined);
    } catch (e) {
      // A refused replacement leaves no limit behind, so a retry does not save it twice.
      await c.env.DB.prepare('DELETE FROM restrictions WHERE id = ? AND account_id = ?').bind(r.id, acc.id).run();
      if (!wasHidden) await c.env.DB.prepare("DELETE FROM hidden_exercises WHERE account_id = ? AND exercise_id = ? AND reason = 'pain'").bind(acc.id, item!.exerciseId).run();
      throw e;
    }
  } else if (row) {
    const cur = workoutFromRow(row, state);
    const hasSets = cur.sets.some((s) => s.itemKey === body.itemKey);
    const snapshot = { ...cur, items: hasSets ? cur.items.map((i) => (i.key === body.itemKey ? { ...i, sets: cur.sets.filter((s) => s.itemKey === i.key).length, notes: [...i.notes, 'Stopped: reported pain.'] } : i)) : cur.items.filter((i) => i.key !== body.itemKey), droppedItems: [...cur.droppedItems, { key: body.itemKey, name: item!.name, reason: 'Stopped: reported pain' }] };
    await updateSnapshot(c.env, acc.id, row.id, snapshot, body.expectedRevision);
  } else {
    const ov = await getOverride(c.env, acc.id, date);
    await saveOverride(c.env, acc.id, date, { ...ov.data, removed: [...(ov.data.removed ?? []), body.itemKey] }, ov.revision);
  }
  return c.json(await today(c.env, acc.id, null));
});

workoutRoutes.get('/days/:date/pain-options', async (c) => {
  // Compatible replacements once the painful exercise's group is blocked (preview before confirming).
  const dateParam = c.req.param('date');
  const { itemKey } = parseQuery(c, z.object({ itemKey: ItemKeyParam }));
  const acc = c.get('account');
  const state = await loadUserState(c.env, acc.id);
  const date = activeDay(state, dateParam);
  const view = await deriveToday(c.env, state, INTERNAL_NAME, false, null);
  const w = currentWorkout(state, view);
  if (w.localDate !== date) fail(400, 'invalid_input', 'Only today');
  const item = w.items.find((i) => i.key === itemKey);
  if (!item) fail(404, 'not_found', 'Exercise not in this workout');
  const catalog = await getCatalog(c.env);
  const from = catalog.view.get(item!.exerciseId)!;
  const ctx = await contextFor(c.env, state, w.setting);
  const blocked: Restriction = { id: 'preview', code: 'pain_injury', status: 'active', duration: 'temporary', note: null, clinicianProvided: false, exerciseId: from.id, similarityGroup: from.similarityGroup, startedOn: date, resolvedOn: null };
  // A different movement first: the same pattern loads the sore joint the same way (UX audit B3).
  const ranked = rankedSubstitutes({ from, role: item!.role, ctx: { ...ctx, restrictions: [...ctx.restrictions, blocked], exclude: usedToday(w.items) }, catalog: catalog.view, limit: 12 });
  const samePattern = (e: { patterns: readonly string[] }) => e.patterns.includes(from.patterns[0]!);
  const other = ranked.filter((o) => !samePattern(o.exercise));
  const options = (other.length ? other : ranked).slice(0, 3);
  return c.json({ itemKey, options: options.map((o) => ({ ...exercisePreview(o.exercise), why: o.why })) });
});

/** Start = freeze today's planned workout as a stable snapshot (idempotent per day). */
/**
 * A phone without signal starts the workout itself and sends the start later with
 * its own id, so sets logged meanwhile already point at the right workout. If the
 * day was started elsewhere first, the existing workout is returned and the phone
 * re-points its queued sets.
 */
const StartBody = z.object({
  clientWorkoutId: z.string().regex(/^wkt_[A-Za-z0-9_-]{8,40}$/).optional(),
  startedAt: z.string().datetime().optional(),
}).default({});

workoutRoutes.post('/days/:date/start', async (c) => {
  const date = c.req.param('date');
  const acc = c.get('account');
  const body = await parseBody(c, StartBody);
  const state = await loadUserState(c.env, acc.id);
  // A start made offline late in the evening may arrive after midnight: it still
  // belongs to the day it was made, and that day's plan is frozen for it.
  assertDate(date, state, body.clientWorkoutId ? 1 : 0);
  const existing = state.workouts.find((w) => w.local_date === date);
  if (existing) return c.json({ workoutId: existing.id, status: existing.status, revision: existing.revision });
  const today = todayFor(state).date;
  const view = await deriveToday(c.env, state, INTERNAL_NAME, false, null, date === today ? undefined : date);
  if (view.state !== 'workout' || !view.workout) fail(409, 'invalid_input', 'Nothing to start today');
  const w = view.workout!;
  const taken = body.clientWorkoutId ? await c.env.DB.prepare('SELECT 1 AS x FROM workouts WHERE id = ?').bind(body.clientWorkoutId).first() : null;
  const id = body.clientWorkoutId && !taken ? body.clientWorkoutId : newId('wkt_');
  const now = nowIso();
  const startedMs = body.startedAt ? Date.parse(body.startedAt) : NaN;
  const startedAt = Number.isFinite(startedMs) && startedMs <= Date.now() && Date.now() - startedMs < 36 * 3_600_000 ? new Date(startedMs).toISOString() : now;
  const { sets: _sets, ...snap } = { ...w, id, status: 'active' as const, revision: 1, startedAt };
  void _sets;
  try {
    await c.env.DB.prepare(
      `INSERT INTO workouts (id, account_id, program_id, local_date, time_zone, slot_index, status, revision, snapshot, started_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', 1, ?, ?, ?, ?)`,
    ).bind(id, acc.id, w.programId, date, w.timeZone, w.slotIndex, JSON.stringify(snap), startedAt, now, now).run();
  } catch (e) {
    if (!String(e).includes('UNIQUE')) throw e;
    const row = await c.env.DB.prepare('SELECT id, status, revision FROM workouts WHERE account_id = ? AND local_date = ?').bind(acc.id, date).first<{ id: string; status: string; revision: number }>();
    return c.json({ workoutId: row!.id, status: row!.status, revision: row!.revision });
  }
  c.executionCtx.waitUntil(noteGaps(c.env, state, w.slotIndex, date).catch(() => undefined));
  return c.json({ workoutId: id, status: 'active', revision: 1 });
});

/** Rebuild the day's plan and record any coverage gaps (no personal data). */
async function noteGaps(env: Env, state: UserState, slotIndex: number, date: string) {
  const catalog = await getCatalog(env);
  const ov = await getOverride(env, state.accountId, date);
  const week = blockPosition(state.program!.startDate, date, state.program!.body.blockWeeks).week;
  const b = buildForDay(env, state, catalog.view, slotIndex, week, ov.data, date);
  if (b) await recordGaps(env, state, b.built, b.setting, ov.data.minutesCap ?? state.profile!.sessionMinutes);
}

const SetBody = z.object({
  id: z.string().min(8).max(64),
  itemKey: z.string().max(40),
  exerciseId: z.string().max(80),
  setIndex: z.number().int().min(0).max(50),
  reps: z.number().int().min(0).max(200).nullable(),
  loadKg: z.number().min(0).max(500).nullable(),
  bandLevel: z.string().max(24).nullable(),
  durationSeconds: z.number().int().min(0).max(7200).nullable(),
  rir: z.number().int().min(0).max(10).nullable(),
  loggedAt: z.string().max(40).pipe(z.iso.datetime({ offset: true })),
})
  // A set is reps or a hold, logged now or earlier (a phone clock may run a little fast).
  .refine((s) => s.reps !== null || s.durationSeconds !== null, 'A set needs reps or a time')
  .refine((s) => Date.parse(s.loggedAt) <= Date.now() + 86_400_000, 'That time hasn’t happened yet');

async function ownedWorkout(env: Env, accountId: string, id: string) {
  const row = await env.DB.prepare('SELECT id, status, revision, local_date, snapshot FROM workouts WHERE id = ? AND account_id = ?').bind(id, accountId).first<{ id: string; status: string; revision: number; local_date: string; snapshot: string }>();
  if (!row) fail(404, 'not_found', 'Workout not found');
  return row!;
}

type SetInput = z.infer<typeof SetBody>;
interface SetLogRow { account_id: string; workout_id: string; item_key: string; exercise_id: string; set_index: number; reps: number | null; load_kg: number | null; band_level: string | null; duration_s: number | null; rir: number | null }

/**
 * Same operation as already stored? The set id is the idempotency key, so a
 * retry must carry the same account, workout and values. `loggedAt` is a
 * client timestamp and is not compared.
 */
export function sameSet(row: SetLogRow, accountId: string, workoutId: string, b: SetInput): boolean {
  return (
    row.account_id === accountId &&
    row.workout_id === workoutId &&
    row.item_key === b.itemKey &&
    row.exercise_id === b.exerciseId &&
    row.set_index === b.setIndex &&
    row.reps === b.reps &&
    row.load_kg === b.loadKg &&
    row.band_level === b.bandLevel &&
    row.duration_s === b.durationSeconds &&
    row.rir === b.rir
  );
}

async function replayOutcome(env: Env, accountId: string, workoutId: string, b: SetInput): Promise<'none' | 'replay' | 'conflict'> {
  const row = await env.DB.prepare('SELECT account_id, workout_id, item_key, exercise_id, set_index, reps, load_kg, band_level, duration_s, rir FROM set_logs WHERE id = ?').bind(b.id).first<SetLogRow>();
  if (!row) return 'none';
  return sameSet(row, accountId, workoutId, b) ? 'replay' : 'conflict';
}

/**
 * Does the set's exercise belong to its item? The current exercise, or any one
 * it held earlier today (swaps made on another device) fit. A dropped item keeps only
 * its key and name, so its set must at least name a catalog exercise.
 */
async function exerciseFits(env: Env, snap: Workout, b: SetInput): Promise<boolean> {
  const item = snap.items.find((i) => i.key === b.itemKey);
  if (item) return item.exerciseId === b.exerciseId || item.substitutedFrom === b.exerciseId || (item.earlierExerciseIds ?? []).includes(b.exerciseId);
  if (!snap.droppedItems.some((d) => d.key === b.itemKey)) return false;
  return !!(await getCatalog(env)).view.get(b.exerciseId);
}

/**
 * Append-only and idempotent: the client-generated set id is the operation key.
 * - exact replay (same id, account, workout and values) → ok, whatever the workout's status now
 * - same id with other values, or another account's/workout's id → 409
 * - new set on a finished or skipped workout → 400 (only active workouts take new sets)
 * - the exercise must be the one the workout has for that item
 */
workoutRoutes.post('/workouts/:id/sets', async (c) => {
  const body = await parseBody(c, SetBody);
  const acc = c.get('account');
  const w = await ownedWorkout(c.env, acc.id, c.req.param('id'));
  const prior = await replayOutcome(c.env, acc.id, w.id, body);
  if (prior === 'replay') return c.json({ ok: true, id: body.id });
  if (prior === 'conflict') fail(409, 'revision_conflict', 'That set id is already used for a different set');
  if (w.status !== 'active') fail(400, 'invalid_input', 'This workout is already finished');
  const snap = JSON.parse(w.snapshot) as Workout;
  if (!snap.items.some((i) => i.key === body.itemKey) && !snap.droppedItems.some((d) => d.key === body.itemKey)) fail(400, 'invalid_input', 'Unknown exercise for this workout');
  if (!(await exerciseFits(c.env, snap, body))) fail(400, 'invalid_input', 'That exercise isn’t part of this item');
  const res = await c.env.DB.prepare(
    `INSERT INTO set_logs (id, account_id, workout_id, item_key, exercise_id, set_index, reps, load_kg, band_level, duration_s, rir, logged_at)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM workouts WHERE id = ? AND account_id = ? AND status = 'active')
     ON CONFLICT(id) DO NOTHING`,
  ).bind(body.id, acc.id, w.id, body.itemKey, body.exerciseId, body.setIndex, body.reps, body.loadKg, body.bandLevel, body.durationSeconds, body.rir, body.loggedAt, w.id, acc.id).run();
  if (!res.meta.changes) {
    // Lost a race: the same id arrived at once from elsewhere, or the workout was just finished.
    const again = await replayOutcome(c.env, acc.id, w.id, body);
    if (again === 'replay') return c.json({ ok: true, id: body.id });
    if (again === 'conflict') fail(409, 'revision_conflict', 'That set id is already used for a different set');
    fail(400, 'invalid_input', 'This workout is already finished');
  }
  return c.json({ ok: true, id: body.id });
});

workoutRoutes.delete('/workouts/:id/sets/:setId', async (c) => {
  const acc = c.get('account');
  await ownedWorkout(c.env, acc.id, c.req.param('id'));
  await c.env.DB.prepare('UPDATE set_logs SET deleted_at = ? WHERE id = ? AND account_id = ? AND workout_id = ? AND deleted_at IS NULL').bind(nowIso(), c.req.param('setId'), acc.id, c.req.param('id')).run();
  return c.json({ ok: true });
});

const FinishBody = z.object({ status: z.enum(['completed', 'partial']), effort: z.enum(['easy', 'about_right', 'too_hard']).nullable().default(null) });

workoutRoutes.post('/workouts/:id/finish', async (c) => {
  const body = await parseBody(c, FinishBody);
  const acc = c.get('account');
  const w = await ownedWorkout(c.env, acc.id, c.req.param('id'));
  if (w.status !== 'active') return c.json({ ok: true, status: w.status }); // idempotent repeat
  // Finished with nothing logged: that's a skipped day, not a session done (audit B5), so the plan doesn't move on.
  const live = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM set_logs WHERE workout_id = ? AND account_id = ? AND deleted_at IS NULL').bind(w.id, acc.id).first<{ n: number }>();
  const status = body.status === 'partial' && !live?.n ? 'skipped' : body.status;
  await c.env.DB.prepare("UPDATE workouts SET status = ?, effort_feedback = ?, finished_at = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND account_id = ? AND status = 'active'").bind(status, body.effort, nowIso(), nowIso(), w.id, acc.id).run();
  return c.json({ ok: true, status });
});

workoutRoutes.post('/workouts/:id/effort', async (c) => {
  const { effort } = await parseBody(c, z.object({ effort: z.enum(['easy', 'about_right', 'too_hard']) }));
  const acc = c.get('account');
  const res = await c.env.DB.prepare('UPDATE workouts SET effort_feedback = ?, updated_at = ? WHERE id = ? AND account_id = ?').bind(effort, nowIso(), c.req.param('id'), acc.id).run();
  if (!res.meta.changes) fail(404, 'not_found', 'Workout not found');
  return c.json({ ok: true });
});

const RecordDayBody = z.object({
  status: z.enum(['completed', 'partial', 'skipped']),
  /**
   * The workout revision the client last saw (0 = no workout yet). Optional for
   * older clients; when given, a mismatch is a 409 instead of overwriting a
   * change made on another device.
   */
  expectedRevision: z.number().int().min(0).optional(),
});

type DayStatus = z.infer<typeof RecordDayBody>['status'];
export type RecordPlan =
  | { kind: 'insert'; status: DayStatus }
  | { kind: 'noop' }
  | { kind: 'update'; status: 'completed' | 'partial' | 'skipped'; oneTap: 'keep' | 'clear' | 'set'; finish: boolean }
  | { kind: 'reject'; status: 409 | 400; message: string };

/**
 * Status transitions for /days/:date/record, explicit:
 * - no workout          → completed | partial (one-tap) or skipped
 * - active              → completed | partial; "skipped" on a started workout records it as partial
 * - completed | partial → any other status (correction); "skipped" only while no set is recorded
 * - skipped             → completed | partial (correction, counted as one-tap)
 * - same status again   → no change (a retried tap)
 * A stale expectedRevision is refused before any of these.
 */
export function planRecord(existing: { status: WorkoutRow['status']; revision: number; one_tap: number } | undefined, status: DayStatus, setCount: number, expectedRevision?: number): RecordPlan {
  const current = existing?.revision ?? 0;
  if (expectedRevision !== undefined && expectedRevision !== current) return { kind: 'reject', status: 409, message: 'This day changed on another device. Reloading…' };
  if (!existing) return { kind: 'insert', status };
  if (existing.status === 'active') return { kind: 'update', status: status === 'skipped' ? 'partial' : status, oneTap: 'keep', finish: true };
  if (existing.status === status) return { kind: 'noop' };
  if (status === 'skipped' && setCount > 0) return { kind: 'reject', status: 409, message: 'This workout has recorded sets, so it can’t be marked as skipped' };
  // Skipped → done: nothing was logged, so it counts as a one-tap record.
  return { kind: 'update', status, oneTap: status === 'skipped' ? 'clear' : existing.status === 'skipped' ? 'set' : 'keep', finish: false };
}

/**
 * One-tap completion, explicit skip, or a late correction for an unlogged day
 * within the correction window. One-tap counts for consistency only.
 */
workoutRoutes.post('/days/:date/record', async (c) => {
  const { status, expectedRevision } = await parseBody(c, RecordDayBody);
  const date = c.req.param('date');
  const acc = c.get('account');
  const state = await loadUserState(c.env, acc.id);
  assertDate(date, state, CORRECTION_WINDOW_DAYS);
  if (!state.program || !state.profile) fail(409, 'invalid_input', 'Finish setup first');
  if (date < state.program!.startDate) fail(400, 'invalid_input', 'That day is before your plan started');
  const existing = state.workouts.find((w) => w.local_date === date);
  const setCount = existing ? state.sets.filter((s) => s.workoutId === existing.id).length : 0;
  const plan = planRecord(existing, status, setCount, expectedRevision);
  const now = nowIso();
  if (plan.kind === 'reject') fail(plan.status, plan.status === 409 ? 'revision_conflict' : 'invalid_input', plan.message);
  if (plan.kind === 'noop') return c.json(await today(c.env, acc.id, null));
  if (plan.kind === 'update') {
    const row = existing!;
    // Conditional on the revision and status this request read: a concurrent change makes it a 409, never a silent overwrite.
    const res = plan.finish
      ? await c.env.DB.prepare("UPDATE workouts SET status = ?, finished_at = ?, revision = revision + 1, updated_at = ? WHERE id = ? AND account_id = ? AND revision = ? AND status = 'active'")
          .bind(plan.status, now, now, row.id, acc.id, row.revision).run()
      : await c.env.DB.prepare("UPDATE workouts SET status = ?, one_tap = CASE ? WHEN 'clear' THEN 0 WHEN 'set' THEN 1 ELSE one_tap END, revision = revision + 1, updated_at = ? WHERE id = ? AND account_id = ? AND revision = ? AND status = ?")
          .bind(plan.status, plan.oneTap, now, row.id, acc.id, row.revision, row.status).run();
    if (!res.meta.changes) fail(409, 'revision_conflict', 'This day changed on another device. Reloading…');
    return c.json(await today(c.env, acc.id, null));
  }
  const program = state.program!;
  const { tz } = todayFor(state);
  const slotIndex = nextSlotIndex({ startDate: program.startDate, slotCount: program.body.slots.length, blockWeeks: program.body.blockWeeks }, historyRecords(state), date);
  const week = blockPosition(program.startDate, date, program.body.blockWeeks).week;
  const catalog = await getCatalog(c.env);
  const ov = await getOverride(c.env, acc.id, date);
  const b = buildForDay(c.env, state, catalog.view, slotIndex, week, ov.data, date);
  if (!b) fail(400, 'invalid_input', 'No equipment saved');
  const planned = plannedWorkout(state, date, tz, slotIndex, b!.built, b!.setting, ov.data.minutesCap ?? null);
  const id = newId('wkt_');
  const { sets: _s, ...snap } = { ...planned, id, status };
  void _s;
  const inserted = await c.env.DB.prepare(
    `INSERT INTO workouts (id, account_id, program_id, local_date, time_zone, slot_index, status, revision, snapshot, one_tap, started_at, finished_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, NULL, ?, ?, ?) ON CONFLICT(account_id, local_date) DO NOTHING`,
  ).bind(id, acc.id, program.id, date, tz, slotIndex, status, JSON.stringify(snap), status === 'skipped' ? 0 : 1, status === 'skipped' ? null : now, now, now).run();
  if (!inserted.meta.changes) fail(409, 'revision_conflict', 'This day changed on another device. Reloading…');
  return c.json(await today(c.env, acc.id, null));
});

/**
 * Days in the correction window the person can still fix from History: planned training days with no
 * record, and recorded days with no logged sets (done or skipped by tap). Today is left to Today.
 */
workoutRoutes.get('/corrections', async (c) => {
  const state = await loadUserState(c.env, c.get('account').id);
  if (!state.program || !state.profile) return c.json({ days: [] });
  const { date: today } = todayFor(state);
  const days: { localDate: string; status: 'completed' | 'partial' | 'skipped' | null; revision: number }[] = [];
  for (let d = 1; d <= CORRECTION_WINDOW_DAYS; d++) {
    const date = addDays(today, -d);
    if (date < state.program.startDate) break;
    const w = state.workouts.find((x) => x.local_date === date);
    if (!w) {
      if (state.profile.weekdays.includes(isoWeekday(date))) days.push({ localDate: date, status: null, revision: 0 });
      continue;
    }
    if (w.status === 'active') continue;
    if (state.sets.some((s) => s.workoutId === w.id)) continue;
    days.push({ localDate: date, status: w.status, revision: w.revision });
  }
  return c.json({ days });
});

workoutRoutes.get('/history', async (c) => {
  const acc = c.get('account');
  const { before, limit } = parseQuery(c, z.object({ before: LocalDate.optional(), limit: z.coerce.number().int().min(1).max(30).default(20) }));
  const rows = await c.env.DB.prepare(
    `SELECT w.id, w.local_date, w.status, w.one_tap, w.effort_feedback, w.snapshot, w.started_at, w.finished_at,
            (SELECT COUNT(*) FROM set_logs s WHERE s.workout_id = w.id AND s.deleted_at IS NULL) AS set_count,
            (SELECT group_concat(DISTINCT s.item_key) FROM set_logs s WHERE s.workout_id = w.id AND s.deleted_at IS NULL) AS logged_keys,
            (SELECT group_concat(DISTINCT s.item_key || '|' || s.exercise_id) FROM set_logs s WHERE s.workout_id = w.id AND s.deleted_at IS NULL) AS logged_ex
       FROM workouts w WHERE w.account_id = ? AND (? IS NULL OR w.local_date < ?)
      ORDER BY w.local_date DESC LIMIT ?`,
  ).bind(acc.id, before ?? null, before ?? null, limit).all<{ id: string; local_date: string; status: string; one_tap: number; effort_feedback: string | null; snapshot: string; set_count: number; logged_keys: string | null; logged_ex: string | null; started_at: string | null; finished_at: string | null }>();
  const prof = await c.env.DB.prepare('SELECT data FROM profiles WHERE account_id = ?').bind(acc.id).first<{ data: string }>();
  const weightKg = prof ? ((JSON.parse(prof.data) as { weightKg?: number | null }).weightKg ?? null) : null;
  const items = rows.results.map((r) => {
    const s = JSON.parse(r.snapshot) as Workout;
    // Only exercises with logged sets; the snapshot holds any swaps made during the workout.
    const logged = new Set((r.logged_keys ?? '').split(',').filter(Boolean));
    // Each exercise actually done, in plan order: sets logged before a swap keep the earlier exercise's name.
    const exercises = s.items.filter((i) => logged.has(i.key)).flatMap((i) => [...new Set((r.logged_ex ?? '').split(',').filter((k) => k.startsWith(`${i.key}|`)).map((k) => k.slice(i.key.length + 1)))]
      .map((id) => (id === i.exerciseId ? i.name : i.earlierNames?.[id] ?? i.name)));
    // Energy only for real sessions with recorded work; one-tap or skipped days get none.
    const actual = r.started_at && r.finished_at ? (Date.parse(r.finished_at) - Date.parse(r.started_at)) / 60000 : null;
    const energy = r.status !== 'skipped' && r.set_count > 0 ? (actual && actual >= 5 && actual <= 240 ? sessionEnergyRange(weightKg, actual, 'actual') : sessionEnergyRange(weightKg, plannedDone(s, logged), 'planned')) : null;
    return { id: r.id, localDate: r.local_date, status: r.status, oneTap: r.one_tap === 1, effort: r.effort_feedback, title: s.title, setting: s.setting, setCount: r.set_count, exercises, energy };
  });
  return c.json({ items, nextBefore: items.length === limit ? items[items.length - 1]!.localDate : null });
});

/** Per-exercise progress from recorded sets only. */
workoutRoutes.get('/progress/:exerciseId', async (c) => {
  const acc = c.get('account');
  if (!z.string().min(1).max(80).safeParse(c.req.param('exerciseId')).success) fail(400, 'invalid_input', 'Bad exercise id');
  const rows = await c.env.DB.prepare(
    `SELECT w.local_date, s.set_index, s.reps, s.load_kg, s.band_level FROM set_logs s JOIN workouts w ON w.id = s.workout_id
      WHERE s.account_id = ? AND s.exercise_id = ? AND s.deleted_at IS NULL ORDER BY w.local_date DESC, s.set_index LIMIT 300`,
  ).bind(acc.id, c.req.param('exerciseId')).all();
  return c.json({ sets: rows.results });
});

/**
 * Strength by exercise variation: best set per session (by estimated 1RM,
 * Epley), newest last. A swapped-in variation keeps its own line.
 */
workoutRoutes.get('/strength', async (c) => {
  const acc = c.get('account');
  const { date: localToday } = todayFor(await loadUserState(c.env, acc.id));
  const rows = await c.env.DB.prepare(
    `SELECT s.exercise_id, w.local_date, s.reps, s.load_kg FROM set_logs s JOIN workouts w ON w.id = s.workout_id
      WHERE s.account_id = ? AND s.deleted_at IS NULL AND s.load_kg IS NOT NULL AND s.load_kg > 0 AND s.reps IS NOT NULL AND s.reps > 0
        AND w.local_date >= ? ORDER BY w.local_date`,
  ).bind(acc.id, addDays(localToday, -180)).all<{ exercise_id: string; local_date: string; reps: number; load_kg: number }>();
  const catalog = await getCatalog(c.env);
  const byEx = new Map<string, Map<string, { loadKg: number; reps: number; e1rm: number }>>();
  for (const r of rows.results) {
    // An assisted machine logs the help it gives: less is stronger, so it is not a lifted load (final audit 7).
    if (catalog.view.get(r.exercise_id)?.load.type === 'assisted_kg') continue;
    const e1rm = r.load_kg * (1 + Math.min(r.reps, 12) / 30);
    const days = byEx.get(r.exercise_id) ?? new Map();
    const cur = days.get(r.local_date);
    if (!cur || e1rm > cur.e1rm) days.set(r.local_date, { loadKg: r.load_kg, reps: r.reps, e1rm });
    byEx.set(r.exercise_id, days);
  }
  const exercises = [...byEx.entries()].map(([id, days]) => {
    const sessions = [...days.entries()].map(([localDate, v]) => ({ localDate, loadKg: v.loadKg, reps: v.reps, e1rm: Math.round(v.e1rm * 10) / 10 })).slice(-12);
    return { exerciseId: id, name: catalog.view.get(id)?.name ?? id, sessions, last: sessions.at(-1)!.localDate };
  });
  exercises.sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : b.sessions.length - a.sessions.length));
  return c.json({ exercises: exercises.slice(0, 20) });
});

/**
 * This week so far (Monday to today, local): working sets logged per major muscle against the plan's
 * weekly sets, counted the same way as the finish card (main muscles of the exercise actually done).
 * Missed days are not "owed": the next session picks up the sequence, so nothing doubles up (PLN-09).
 */
workoutRoutes.get('/week', async (c) => {
  const acc = c.get('account');
  const state = await loadUserState(c.env, acc.id);
  if (!state.profile || !state.program) return c.json({ weekStart: null, sessions: { done: 0, planned: 0, left: 0 }, muscles: [] });
  const { date } = todayFor(state);
  const weekStart = weekStartOf(date, state.profile.weekStartsOn);
  const catalog = await getCatalog(c.env);
  const venue = state.profile.defaultSetting;
  const cov = weeklyCoverage(state.program.body, catalog.view, venue, state.profile.weekdays.length);
  // Every muscle of a priority area counts as priority (arms = biceps and triceps).
  const focus: string[] = priorityAreas(state.profile.focusAreas).flatMap((a) => [...PRIORITY_AREAS[a].targets]);
  const NOT_MUSCLES = new Set(['cardio', 'full_body', 'mobility']);
  const done = new Map<string, number>();
  let sessionsDone = 0;
  for (const row of state.workouts.filter((w) => w.local_date >= weekStart && w.local_date <= date && (w.status === 'completed' || w.status === 'partial'))) {
    sessionsDone++;
    for (const m of await trainedFor(c.env, workoutFromRow(row, state), catalog.view)) done.set(m.target, (done.get(m.target) ?? 0) + m.sets);
  }
  let planned = 0, left = 0;
  for (let d = 0; d < 7; d++) {
    const day = addDays(weekStart, d);
    // The whole week's schedule, as the muscle targets are (final audit: "1 of 2" with 3 planned).
    if (!state.profile.weekdays.includes(isoWeekday(day))) continue;
    // Days before the plan starts are not planned days.
    if (day < state.program.startDate) continue;
    planned++;
    if (day > date || (day === date && !state.workouts.some((w) => w.local_date === day && w.status !== 'active'))) left++;
  }
  const keys = [...new Set([...focus, ...MAJOR_MUSCLES, ...Object.keys(cov), ...done.keys()])].filter((t) => !NOT_MUSCLES.has(t));
  const muscles = keys
    .map((t) => ({ target: t, done: done.get(t) ?? 0, planned: Math.round(cov[t]?.direct ?? 0), priority: focus.includes(t) }))
    .filter((m) => m.planned > 0 || m.done > 0);
  // An extra day counts toward the week, so the days left never exceed what the week still needs.
  left = Math.min(left, Math.max(0, planned - sessionsDone));
  return c.json({ weekStart, sessions: { done: sessionsDone, planned, left }, muscles });
});

workoutRoutes.get('/consistency', async (c) => {
  const acc = c.get('account');
  const state = await loadUserState(c.env, acc.id);
  if (!state.profile || !state.program) return c.json({ weeks: [] });
  const { date } = todayFor(state);
  const weeks: { weekStart: string; planned: number; done: number; partial: number; skipped: number }[] = [];
  // Calendar weeks on the person's week start, newest first (this week so far, then five full weeks).
  const thisWeek = weekStartOf(date, state.profile.weekStartsOn);
  for (let k = 0; k < 6; k++) {
    const start = addDays(thisWeek, -7 * k);
    const end = addDays(start, 6);
    let planned = 0;
    for (let d = 0; d < 7; d++) {
      const day = addDays(start, d);
      if (day < state.program.startDate || day > date) continue;
      const r = resolveDay({ startDate: state.program.startDate, slotCount: state.program.body.slots.length, blockWeeks: state.program.body.blockWeeks }, state.profile.weekdays, [], day);
      if (r.kind === 'training') planned++;
    }
    const inRange = state.workouts.filter((w) => w.local_date >= start && w.local_date <= end);
    weeks.push({ weekStart: start, planned, done: inRange.filter((w) => w.status === 'completed').length, partial: inRange.filter((w) => w.status === 'partial').length, skipped: inRange.filter((w) => w.status === 'skipped').length });
  }
  return c.json({ weeks });
});
