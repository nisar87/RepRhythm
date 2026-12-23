import { Hono } from 'hono';
import { z } from 'zod';
import { EquipmentSetting, normalizeAccountNumber, ProfileData, RestrictionInput, Setting, type Restriction } from '@reprhythm/contracts';
import { PRIORITY_AREAS, addDays, isoWeekday, nextSlotIndex, blockChanges, blockPosition, rotatedBody, composeFromTemplate, explainPlan, rationaleView, localDateInZone, priorityAreas, putPriorityFirst, slotSeconds, type PriorityArea } from '@reprhythm/planning';
import type { AppEnv } from '../env.js';
import { historyLookup, historyRecords, loadUserState, planningContext } from '../state.js';
import { buildForDay, ensureTemplateProgram, generationStatus, personOf, personaliseProgram, todayFor } from '../service.js';
import { getCatalog } from '../catalog.js';
import { applyLimitsToActive } from './workouts.js';
import { fail, newId, nowIso, parseBody } from '../util.js';
import { numberHash } from '../auth.js';
import { consume, hourWindow } from '../ratelimit.js';

export const profileRoutes = new Hono<AppEnv>();


profileRoutes.get('/profile', async (c) => {
  const s = await loadUserState(c.env, c.get('account').id);
  // Names from the catalog, so Settings shows "Seated Dumbbell Shoulder Press", not an id.
  const { view } = await getCatalog(c.env);
  const ids = [...s.restrictions.map((r) => r.exerciseId), ...s.hidden.map((h) => h.exerciseId)].filter((x): x is string => !!x);
  const exerciseNames = Object.fromEntries(ids.map((id) => [id, view.get(id)?.name ?? null]).filter(([, n]) => n));
  return c.json({ profile: s.profile, revision: s.profileRevision, equipment: s.equipment, restrictions: s.restrictions, hidden: s.hidden, exerciseNames });
});

const OnboardingBody = z.object({
  profile: ProfileData,
  equipment: z.array(EquipmentSetting).min(1).max(2),
  restrictions: z.array(RestrictionInput).max(10).default([]),
  expectedRevision: z.number().int().min(0),
})
  // The plan follows these: each weekday once, and the main goal among the goals (final audit 8).
  .refine((b) => new Set(b.profile.weekdays).size === b.profile.weekdays.length, 'Each training day once')
  .refine((b) => b.profile.goals.includes(b.profile.primaryGoal), 'The main goal must be one of the goals');

/** Saves the whole setup at once (onboarding or edit). Bumps the profile revision. */
profileRoutes.put('/profile', async (c) => {
  const body = await parseBody(c, OnboardingBody);
  const acc = c.get('account');
  const db = c.env.DB;
  const now = nowIso();
  const today = localDateInZone(new Date(), body.profile.timeZone);
  const settings = new Set(body.equipment.map((e) => e.setting));
  if (!settings.has(body.profile.defaultSetting)) fail(400, 'invalid_input', 'Usual setting needs equipment');
  // The setup form loads and edits units and the optional body inputs too, so what it sends is saved
  // as is: a changed unit sticks and a cleared height stays cleared.
  const stmts: D1PreparedStatement[] = [];
  if (body.expectedRevision === 0) {
    stmts.push(db.prepare('INSERT INTO profiles (account_id, revision, data, updated_at) VALUES (?, 1, ?, ?)').bind(acc.id, JSON.stringify(body.profile), now));
  } else {
    stmts.push(db.prepare('UPDATE profiles SET revision = revision + 1, data = ?, updated_at = ? WHERE account_id = ? AND revision = ?').bind(JSON.stringify(body.profile), now, acc.id, body.expectedRevision));
  }
  try {
    const [first] = await db.batch(stmts);
    if (!first?.meta.changes) fail(409, 'revision_conflict', 'Your profile changed on another device. Reload and try again.');
  } catch (e) {
    if (String(e).includes('UNIQUE')) fail(409, 'revision_conflict', 'Your profile changed on another device. Reload and try again.');
    throw e;
  }
  const rest: D1PreparedStatement[] = [];
  for (const eq of body.equipment) {
    rest.push(db.prepare('INSERT INTO equipment_settings (account_id, setting, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(account_id, setting) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at').bind(acc.id, eq.setting, JSON.stringify(eq), now));
  }
  for (const s of ['gym', 'home'] as const) if (!settings.has(s)) rest.push(db.prepare('DELETE FROM equipment_settings WHERE account_id = ? AND setting = ?').bind(acc.id, s));
  if (body.expectedRevision === 0) {
    for (const r of body.restrictions) {
      const restriction: Restriction = { id: newId('rst_'), ...r, note: r.note ?? null, clinicianProvided: r.clinicianProvided ?? false, status: 'active', exerciseId: null, similarityGroup: null, startedOn: today, resolvedOn: null };
      rest.push(db.prepare('INSERT INTO restrictions (id, account_id, data, status, updated_at) VALUES (?, ?, ?, ?, ?)').bind(restriction.id, acc.id, JSON.stringify(restriction), 'active', now));
    }
    rest.push(db.prepare('UPDATE accounts SET onboarded_at = COALESCE(onboarded_at, ?), updated_at = ? WHERE id = ?').bind(now, now, acc.id));
  } else {
    // Edits: the form's limits replace the active setup limits in the same batch as the
    // equipment, so a dropped connection can't leave half of them changed. A limit whose
    // duration, note or doctor flag changed is resolved and started again (history keeps both).
    // Pain reports and other exercise-specific limits are not part of the form and stay.
    const active = await db.prepare("SELECT data FROM restrictions WHERE account_id = ? AND status = 'active'").bind(acc.id).all<{ data: string }>();
    const current = active.results.map((r) => JSON.parse(r.data) as Restriction).filter((r) => r.code !== 'pain_injury' && !r.exerciseId && !r.similarityGroup);
    const same = (a: Restriction, b: (typeof body.restrictions)[number]) =>
      a.duration === b.duration && (a.note ?? null) === (b.note?.trim() || null) && a.clinicianProvided === (b.clinicianProvided ?? false);
    for (const r of current) {
      const wanted = body.restrictions.find((b) => b.code === r.code);
      if (wanted && same(r, wanted)) continue;
      const resolved: Restriction = { ...r, status: 'resolved', resolvedOn: today };
      rest.push(db.prepare("UPDATE restrictions SET data = ?, status = 'resolved', updated_at = ? WHERE id = ? AND account_id = ?").bind(JSON.stringify(resolved), now, r.id, acc.id));
    }
    for (const b of body.restrictions) {
      const old = current.find((r) => r.code === b.code);
      if (old && same(old, b)) continue;
      const restriction: Restriction = { id: newId('rst_'), ...b, note: b.note?.trim() || null, clinicianProvided: b.clinicianProvided ?? false, status: 'active', exerciseId: null, similarityGroup: null, startedOn: today, resolvedOn: null };
      rest.push(db.prepare('INSERT INTO restrictions (id, account_id, data, status, updated_at) VALUES (?, ?, ?, ?, ?)').bind(restriction.id, acc.id, JSON.stringify(restriction), 'active', now));
    }
  }
  await db.batch(rest);
  const state = await loadUserState(c.env, acc.id);
  const { program } = await ensureTemplateProgram(c.env, state, await getCatalog(c.env));
  if (body.expectedRevision > 0) await applyLimitsToActive(c.env, acc.id).catch(() => false);
  // Setup always saves; with no approved exercises for this kit yet, Today shows the coverage gap.
  return c.json({ revision: state.profileRevision, programId: program?.id ?? null, programSource: program?.source ?? null });
});

/** Schedule check-in accepted: train on these weekdays from now on (the person confirmed it). */
profileRoutes.post('/profile/schedule', async (c) => {
  const body = await parseBody(c, z.object({ weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7), expectedRevision: z.number().int().min(1) }));
  const weekdays = [...new Set(body.weekdays)].sort((a, b) => a - b);
  const acc = c.get('account');
  const current = (await loadUserState(c.env, acc.id)).profile;
  if (!current) return fail(409, 'invalid_input', 'Finish setup first');
  const res = await c.env.DB.prepare('UPDATE profiles SET revision = revision + 1, data = ?, updated_at = ? WHERE account_id = ? AND revision = ?')
    .bind(JSON.stringify({ ...current, weekdays }), nowIso(), acc.id, body.expectedRevision).run();
  if (!res.meta.changes) fail(409, 'revision_conflict', 'Your profile changed on another device. Reload and try again.');
  const next = await loadUserState(c.env, acc.id);
  const { program } = await ensureTemplateProgram(c.env, next, await getCatalog(c.env));
  // A new day count is a new plan; personalise it in the background like any setup change.
  return c.json({ revision: next.profileRevision, weekdays, programId: program?.id ?? null });
});

/**
 * "Put first" in "Why this plan?": move one priority area to the front of the
 * stored focus, so it gets session room first, and rebuild the plan.
 */
const PriorityFirstBody = z.object({ area: z.enum(Object.keys(PRIORITY_AREAS) as [PriorityArea, ...PriorityArea[]]), expectedRevision: z.number().int().min(1) });
profileRoutes.post('/profile/priority-first', async (c) => {
  const body = await parseBody(c, PriorityFirstBody);
  const acc = c.get('account');
  const state = await loadUserState(c.env, acc.id);
  const current = state.profile;
  if (!current) return fail(409, 'invalid_input', 'Finish setup first');
  if (!priorityAreas(current.focusAreas).includes(body.area)) fail(400, 'invalid_input', 'That area is not one of your priorities');
  const profile = { ...current, focusAreas: putPriorityFirst(current.focusAreas, body.area) };
  const res = await c.env.DB.prepare('UPDATE profiles SET revision = revision + 1, data = ?, updated_at = ? WHERE account_id = ? AND revision = ?')
    .bind(JSON.stringify(profile), nowIso(), acc.id, body.expectedRevision).run();
  if (!res.meta.changes) fail(409, 'revision_conflict', 'Your profile changed on another device. Reload and try again.');
  const next = await loadUserState(c.env, acc.id);
  const { program } = await ensureTemplateProgram(c.env, next, await getCatalog(c.env));
  return c.json({ revision: next.profileRevision, programId: program?.id ?? null, priorities: priorityAreas(profile.focusAreas) });
});

/** Add or change one place's equipment (the Gym/Home picker on Today). */
profileRoutes.put('/equipment/:setting', async (c) => {
  const parsed = Setting.safeParse(c.req.param('setting'));
  if (!parsed.success) fail(400, 'invalid_input', 'Unknown setting');
  const setting = parsed.data!;
  const body = await parseBody(c, EquipmentSetting.omit({ setting: true }));
  if (body.items.length === 0) fail(400, 'invalid_input', 'Pick at least one item (bodyweight counts)');
  const acc = c.get('account');
  const before = await loadUserState(c.env, acc.id);
  if (!before.profile) fail(409, 'invalid_input', 'Finish setup first');
  const eq = { setting, ...body };
  await c.env.DB.prepare('INSERT INTO equipment_settings (account_id, setting, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(account_id, setting) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at')
    .bind(acc.id, setting, JSON.stringify(eq), nowIso()).run();
  const state = await loadUserState(c.env, acc.id);
  const { program } = await ensureTemplateProgram(c.env, state, await getCatalog(c.env));
  return c.json({ ok: true, programSource: program?.source ?? null, added: !before.equipment[setting] });
});

profileRoutes.post('/restrictions', async (c) => {
  const body = await parseBody(c, RestrictionInput);
  const acc = c.get('account');
  const state = await loadUserState(c.env, acc.id);
  if (!state.profile) fail(409, 'invalid_input', 'Finish setup first');
  const r: Restriction = { id: newId('rst_'), ...body, note: body.note ?? null, clinicianProvided: body.clinicianProvided ?? false, status: 'active', exerciseId: null, similarityGroup: null, startedOn: localDateInZone(new Date(), state.profile!.timeZone), resolvedOn: null };
  await c.env.DB.prepare('INSERT INTO restrictions (id, account_id, data, status, updated_at) VALUES (?, ?, ?, ?, ?)').bind(r.id, acc.id, JSON.stringify(r), 'active', nowIso()).run();
  await applyLimitsToActive(c.env, acc.id).catch(() => false);
  return c.json({ restriction: r });
});

profileRoutes.post('/restrictions/:id/resolve', async (c) => {
  const acc = c.get('account');
  const row = await c.env.DB.prepare('SELECT data FROM restrictions WHERE id = ? AND account_id = ?').bind(c.req.param('id'), acc.id).first<{ data: string }>();
  if (!row) fail(404, 'not_found', 'Not found');
  const r = JSON.parse(row!.data) as Restriction;
  const state = await loadUserState(c.env, acc.id);
  const resolved: Restriction = { ...r, status: 'resolved', resolvedOn: localDateInZone(new Date(), state.profile?.timeZone ?? 'UTC') };
  const stmts = [c.env.DB.prepare('UPDATE restrictions SET data = ?, status = ?, updated_at = ? WHERE id = ? AND account_id = ?').bind(JSON.stringify(resolved), 'resolved', nowIso(), r.id, acc.id)];
  if (r.code === 'pain_injury' && r.exerciseId) {
    stmts.push(c.env.DB.prepare("DELETE FROM hidden_exercises WHERE account_id = ? AND exercise_id = ? AND reason = 'pain'").bind(acc.id, r.exerciseId));
  }
  await c.env.DB.batch(stmts);
  return c.json({ restriction: resolved });
});

profileRoutes.post('/hidden', async (c) => {
  const { exerciseId } = await parseBody(c, z.object({ exerciseId: z.string().max(80) }));
  if (!(await getCatalog(c.env)).view.get(exerciseId)) fail(400, 'invalid_input', 'Unknown exercise');
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM hidden_exercises WHERE account_id = ?').bind(c.get('account').id).first<{ n: number }>();
  if ((n?.n ?? 0) >= 300) fail(400, 'invalid_input', 'Too many hidden exercises');
  await c.env.DB.prepare("INSERT INTO hidden_exercises (account_id, exercise_id, reason, created_at) VALUES (?, ?, 'dislike', ?) ON CONFLICT DO NOTHING").bind(c.get('account').id, exerciseId, nowIso()).run();
  return c.json({ ok: true });
});

profileRoutes.delete('/hidden/:exerciseId', async (c) => {
  await c.env.DB.prepare("DELETE FROM hidden_exercises WHERE account_id = ? AND exercise_id = ? AND reason = 'dislike'").bind(c.get('account').id, c.req.param('exerciseId')).run();
  return c.json({ ok: true });
});

/**
 * Personalise with Claude (or reuse). By default the work runs in the
 * background so a dropped connection cannot lose it; `wait: true` holds the
 * connection and returns the outcome (used by tooling).
 */
profileRoutes.post('/programs/prepare', async (c) => {
  const { force, wait, rejectForTest } = await parseBody(c, z.object({ force: z.boolean().default(false), wait: z.boolean().default(false), rejectForTest: z.boolean().optional() }));
  if (rejectForTest && ((c.env.ENVIRONMENT !== 'staging' && c.env.ENVIRONMENT !== 'test') || !wait)) fail(400, 'invalid_input', 'Not available');
  const accountId = c.get('account').id;
  const state = await loadUserState(c.env, accountId);
  if (!state.profile) fail(409, 'invalid_input', 'Finish setup first');
  if (!wait) {
    const stub = c.env.PROGRAM_RUNNER.get(c.env.PROGRAM_RUNNER.idFromName(accountId));
    await stub.fetch('https://runner/start', { method: 'POST', body: JSON.stringify({ accountId, force }) });
    return c.json({ status: 'started' }, 202);
  }
  const out = await personaliseProgram(c.env, state, { force, rejectForTest });
  return c.json({ status: out.status, programId: out.program.id, source: out.program.source, summary: out.program.body.summary, ...('reason' in out ? { reason: out.reason } : {}) });
});

/** Where personalisation stands, for the Today label. Reads only. */
profileRoutes.get('/programs/status', async (c) => {
  const state = await loadUserState(c.env, c.get('account').id);
  if (!state.profile) fail(409, 'invalid_input', 'Finish setup first');
  return c.json({ programId: state.program?.id ?? null, source: state.program?.source ?? null, ...(await generationStatus(c.env, state)) });
});

profileRoutes.get('/program', async (c) => {
  const state = await loadUserState(c.env, c.get('account').id);
  return c.json({ program: state.program });
});

/** "Why this plan?": the choices behind the current program, from the user's own inputs. No Claude calls. */
profileRoutes.get('/plan/why', async (c) => {
  const state = await loadUserState(c.env, c.get('account').id);
  if (!state.profile) fail(409, 'invalid_input', 'Finish setup first');
  const catalog = await getCatalog(c.env);
  const { program } = await ensureTemplateProgram(c.env, state, catalog);
  if (!program) fail(409, 'unsupported_scenario', 'No approved exercises fit your equipment yet');
  const p = state.profile!;
  const gymCtx = planningContext(state, 'gym');
  const homeCtx = planningContext(state, 'home');
  const asked = Setting.safeParse(c.req.query('setting'));
  const venue = asked.success && (asked.data === 'gym' ? gymCtx : homeCtx) ? asked.data : p.defaultSetting === 'home' && homeCtx ? 'home' : gymCtx ? 'gym' : 'home';
  // This block's exercises (D-39), so Why names what Today will show.
  const block = blockPosition(program!.startDate, todayFor(state).date, program!.body.blockWeeks).block;
  const rot = { program: program!.body, startDate: program!.startDate, block, catalog: catalog.view, historyFor: historyLookup(state), experience: p.experience };
  const body = rotatedBody({ ...rot, gymCtx, homeCtx });
  const venueCtx = venue === 'gym' ? gymCtx : homeCtx;
  const rotation = venueCtx ? blockChanges({ ...rot, ctx: venueCtx }, (id) => catalog.view.get(id)?.name ?? id) : [];
  const why = explainPlan({
    program: body, catalog: catalog.view, goals: p.goals, primaryGoal: p.primaryGoal, experience: p.experience, focusAreas: p.focusAreas,
    daysPerWeek: p.weekdays.length, sessionMinutes: p.sessionMinutes, venue, gymCtx, homeCtx, startingPoint: p.startingPoint, ...personOf(p),
  });
  // "Designed for you": Claude's reasons, with numbers and pictures taken from the saved plan.
  const starter = program!.source === 'claude' || program!.source === 'library'
    ? composeFromTemplate({ daysPerWeek: p.weekdays.length, experience: p.experience, primaryGoal: p.primaryGoal, goals: p.goals, focusAreas: p.focusAreas, gymCtx, homeCtx, catalog: catalog.view, sessionMinutes: p.sessionMinutes, startingPoint: p.startingPoint, ...personOf(p) })
    : null;
  const rationale = rationaleView(program!.body.rationale ?? [], body, starter, catalog.view, venue, p.weekdays.length);
  const sessions = body.slots.map((s) => ({ title: s.title, minutes: Math.round(slotSeconds(s, catalog.view) / 60), exercises: s.items.length, sets: s.items.reduce((n, i) => n + i.sets, 0) }));
  // The plan revision lets the app check that Today shows the same plan.
  return c.json({ venue, profileRevision: state.profileRevision, source: program!.source, model: program!.model, rationale, guidanceVersion: program!.body.guidanceVersion ?? null, program: { id: program!.id, revision: program!.revision }, ...why, sessions, block, rotation });
});

/**
 * The week's plan as a sheet to save or share (PDF): each session with the exercises, sets,
 * reps, rest and pictures Today would show, at the usual place. No Claude calls.
 */
profileRoutes.get('/plan/sheet', async (c) => {
  const state = await loadUserState(c.env, c.get('account').id);
  if (!state.profile) fail(409, 'invalid_input', 'Finish setup first');
  const catalog = await getCatalog(c.env);
  const { program } = await ensureTemplateProgram(c.env, state, catalog);
  if (!program) fail(409, 'unsupported_scenario', 'No approved exercises fit your equipment yet');
  const s = { ...state, program: program! };
  const p = s.profile!;
  const today = todayFor(s).date;
  const from = program!.startDate > today ? program!.startDate : today;
  const week = blockPosition(program!.startDate, from, program!.body.blockWeeks).week;
  const n = program!.body.slots.length;
  // Which days each session falls on in the coming week, starting from the next one due.
  const first = nextSlotIndex({ startDate: program!.startDate, slotCount: n, blockWeeks: program!.body.blockWeeks }, historyRecords(s), from);
  const days = new Map<number, number[]>();
  let k = 0;
  for (let d = 0; d < 7; d++) {
    const date = addDays(from, d);
    const wd = isoWeekday(date);
    if (!p.weekdays.includes(wd)) continue;
    const slot = (first + k++) % n;
    days.set(slot, [...(days.get(slot) ?? []), wd]);
  }
  const order = [...Array(n).keys()].map((i) => (first + i) % n);
  // ?setting=home shows the plan as it would run at the other place (the AI connector asks for both).
  const asked = Setting.safeParse(c.req.query('setting'));
  const override = asked.success ? { setting: asked.data } : {};
  const sessions = order.map((slot) => {
    const b = buildForDay(c.env, s, catalog.view, slot, week, override, from);
    const items = (b?.built.items ?? []).filter((i) => i.role !== 'warmup').map((i) => ({
      name: i.name, role: i.role, sets: i.sets, repsMin: i.repsMin, repsMax: i.repsMax, durationSeconds: i.durationSeconds, restSeconds: i.restSeconds,
      rirTarget: i.rirTarget, pose: i.pose, alt: i.alt, mainTargets: i.mainTargets, loadType: i.loadType, key: i.key, exerciseId: i.exerciseId,
    }));
    return { slotCode: program!.body.slots[slot]!.slotCode, title: program!.body.slots[slot]!.title, weekdays: days.get(slot) ?? [], minutes: b?.built.estimatedMinutes ?? null, setting: b?.setting ?? p.defaultSetting, items };
  });
  return c.json({
    name: state.account?.preferredName ?? null, goals: p.goals, primaryGoal: p.primaryGoal, experience: p.experience, focusAreas: p.focusAreas,
    weekdays: p.weekdays, sessionMinutes: p.sessionMinutes, startDate: program!.startDate, blockWeeks: program!.body.blockWeeks, sessions,
  });
});

/** Self-service deletion: disables first, then purges everything owned. */
profileRoutes.delete('/account', async (c) => {
  const { number } = await parseBody(c, z.object({ confirm: z.literal('DELETE'), number: z.string().max(20) }));
  const id = c.get('account').id;
  const db = c.env.DB;
  // Re-check the account number, so an unlocked or borrowed phone can't erase the account.
  // Five wrong tries an hour, then it waits.
  if (!(await consume(db, `rl:del:${id}`, hourWindow(), 5))) fail(429, 'rate_limited', 'Too many tries. Try again in an hour.');
  const digits = normalizeAccountNumber(number);
  const owner = digits ? await db.prepare('SELECT 1 AS ok FROM accounts WHERE id = ? AND number_hash = ?').bind(id, await numberHash(c.env, digits)).first() : null;
  if (!owner) fail(403, 'invalid_auth', 'That number doesn’t match this account');
  // The last admin can't delete itself: nobody could create or replace numbers afterwards.
  if (c.get('account').role === 'admin') {
    const admins = await db.prepare("SELECT COUNT(*) AS n FROM accounts WHERE role = 'admin' AND status = 'active'").first<{ n: number }>();
    if ((admins?.n ?? 0) <= 1) fail(409, 'forbidden', 'This is the only admin account, so it can’t be deleted.');
  }
  await db.prepare("UPDATE accounts SET status = 'deleting', updated_at = ? WHERE id = ?").bind(nowIso(), id).run();
  const tables = ['body_logs', 'reminder_dispatches', 'push_subscriptions', 'reminder_settings', 'feedback', 'nutrition_snapshots', 'set_logs', 'workouts', 'day_overrides', 'programs', 'hidden_exercises', 'restrictions', 'equipment_settings', 'profiles', 'operations', 'generation_requests', 'device_sessions', 'exercise_pins', 'working_weights', 'ai_changes', 'oauth_tokens', 'oauth_codes', 'oauth_grants'];
  await db.batch([
    ...tables.map((t) => db.prepare(`DELETE FROM ${t} WHERE account_id = ?`).bind(id)),
    db.prepare("UPDATE catalog_reviews SET reviewer_account_id = 'deleted' WHERE reviewer_account_id = ?").bind(id),
    db.prepare('DELETE FROM accounts WHERE id = ?').bind(id),
  ]);
  const left = await db.prepare('SELECT (SELECT COUNT(*) FROM workouts WHERE account_id = ?) + (SELECT COUNT(*) FROM accounts WHERE id = ?) AS n').bind(id, id).first<{ n: number }>();
  if (left?.n) fail(503, 'temporarily_unavailable', 'Deletion is still in progress. Try again.');
  return c.json({ deleted: true });
});

profileRoutes.get('/export', async (c) => {
  const id = c.get('account').id;
  const db = c.env.DB;
  const pick = (sql: string) => db.prepare(sql).bind(id);
  const [acc, prof, eq, rs, hid, progs, ws, sets, nut, fb, rem, body, overrides, gens, sessions, pushes] = await db.batch([
    pick('SELECT preferred_name, created_at FROM accounts WHERE id = ?'),
    pick('SELECT data FROM profiles WHERE account_id = ?'),
    pick('SELECT data FROM equipment_settings WHERE account_id = ?'),
    pick('SELECT data FROM restrictions WHERE account_id = ?'),
    pick('SELECT exercise_id, reason, created_at FROM hidden_exercises WHERE account_id = ?'),
    pick('SELECT id, source, start_date, body, created_at FROM programs WHERE account_id = ?'),
    pick('SELECT id, local_date, status, snapshot, effort_feedback, started_at, finished_at FROM workouts WHERE account_id = ?'),
    pick('SELECT workout_id, exercise_id, set_index, reps, load_kg, band_level, duration_s, rir, logged_at FROM set_logs WHERE account_id = ? AND deleted_at IS NULL'),
    pick('SELECT method, inputs, targets, created_at FROM nutrition_snapshots WHERE account_id = ?'),
    pick('SELECT kind, message, screen, contact_ok, created_at FROM feedback WHERE account_id = ?'),
    pick('SELECT daily, missed_prompt, time, updated_at FROM reminder_settings WHERE account_id = ?'),
    pick('SELECT local_date, weight_kg, waist_cm FROM body_logs WHERE account_id = ? ORDER BY local_date'),
    pick('SELECT local_date, data, updated_at FROM day_overrides WHERE account_id = ? ORDER BY local_date'),
    pick('SELECT kind, status, outcome, model, created_at FROM generation_requests WHERE account_id = ? ORDER BY created_at'),
    pick('SELECT created_at, last_seen_at, revoked_at FROM device_sessions WHERE account_id = ? ORDER BY created_at'),
    pick('SELECT created_at FROM push_subscriptions WHERE account_id = ? ORDER BY created_at'),
  ]);
  return c.json(
    { exportedAt: nowIso(), account: acc!.results[0], profile: prof!.results, equipment: eq!.results, restrictions: rs!.results, hidden: hid!.results, programs: progs!.results, workouts: ws!.results, sets: sets!.results, nutritionSnapshots: nut!.results, feedback: fb!.results, reminders: rem!.results, bodyLogs: body!.results,
      dayChanges: overrides!.results, planDesignAttempts: gens!.results, signedInPhones: sessions!.results, reminderDevices: pushes!.results },
    200,
    { 'content-disposition': 'attachment; filename="reprhythm-export.json"' },
  );
});
