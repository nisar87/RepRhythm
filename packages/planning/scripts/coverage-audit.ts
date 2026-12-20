/**
 * Useful approved coverage for one profile: for each main muscle (and home
 * conditioning), which exercises the user can actually receive, and why every
 * other candidate in the catalog cannot (review status, setting, equipment,
 * restriction). Then what the planner selects for a balanced week.
 *
 * PROFILE=home_mini_beginner|gym6_hbp [APPROVED=batch files, comma] tsx scripts/coverage-audit.ts
 */
import { readFileSync } from 'node:fs';
import { Exercise, type Restriction, type Target } from '@reprhythm/contracts';
import { catalogView, composeFromTemplate, ineligibility, mainTargetsOf, weeklyCoverage, type PlanningContext } from '../src/index.js';

const root = new URL('../../../', import.meta.url);
const load = (f: string) => (JSON.parse(readFileSync(new URL(`content/catalog/starter/${f}.json`, root), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const batch = (f: string) => { const src = readFileSync(new URL(`content/catalog/reviews/${f}`, root), 'utf8'); return ['BATCH', 'REVISED'].flatMap((k) => { const part = src.split(`export const ${k} = [`)[1]; return part ? [...part.split('];')[0]!.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]!) : []; }); };
const APPROVED = new Set((process.env.APPROVED ?? 'starter-batch-1.mjs,starter-batch-2.mjs,starter-batch-3.mjs,starter-batch-4.mjs').split(',').flatMap(batch));
const all = [...load('gym'), ...load('home-bands')];
const approvedView = catalogView(all.map((e) => (APPROVED.has(e.id) ? { ...e, review: { ...e.review, status: 'approved' as const } } : e)));
const asIfApproved = (e: Exercise) => ({ ...e, review: { ...e.review, status: 'approved' as const } });
const hbp: Restriction = { id: 'r', code: 'high_blood_pressure', status: 'active', duration: 'ongoing', note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-12-01', resolvedOn: null };
const OWNER_KIT = ['bodyweight', 'floor_mat', 'wall', 'step_or_box', 'flat_bench', 'adjustable_bench', 'mini_loop_band', 'long_loop_band', 'dumbbell', 'kettlebell', 'barbell', 'ez_bar', 'trap_bar', 'weight_plate', 'squat_rack', 'bench_press_station', 'landmine', 'preacher_bench', 'cable_station', 'dual_cable_crossover', 'smith_machine', 'leg_press', 'hack_squat', 'leg_extension', 'lying_leg_curl', 'seated_leg_curl', 'hip_thrust_machine', 'hip_abduction_machine', 'hip_adduction_machine', 'glute_kickback_machine', 'standing_calf_raise_machine', 'seated_calf_raise_machine', 'chest_press_machine', 'incline_chest_press_machine', 'pec_deck', 'shoulder_press_machine', 'lateral_raise_machine', 'lat_pulldown', 'seated_row_machine', 'chest_supported_row_machine', 'assisted_pullup_machine', 'back_extension_bench', 'ab_crunch_machine', 'pullup_bar', 'dip_station', 'medicine_ball', 'stability_ball', 'ab_wheel', 'treadmill', 'stationary_bike', 'rowing_machine', 'elliptical', 'stair_climber'];
const PROFILES: Record<string, { ctx: PlanningContext; days: number; mins: number; experience: 'beginner' | 'experienced'; goals: ('muscle_gain' | 'fat_loss')[]; focus: Target[] }> = {
  home_mini_beginner: { ctx: { setting: 'home', inventory: new Set(['bodyweight', 'floor_mat', 'wall', 'chair', 'mini_loop_band']), restrictions: [], hidden: [] }, days: 3, mins: 45, experience: 'beginner', goals: ['muscle_gain', 'fat_loss'], focus: [] },
  gym6_hbp: { ctx: { setting: 'gym', inventory: new Set(OWNER_KIT), restrictions: [hbp], hidden: [] }, days: 6, mins: 60, experience: 'experienced', goals: ['muscle_gain'], focus: ['chest', 'side_delts', 'biceps'] },
};
const P = PROFILES[process.env.PROFILE ?? 'home_mini_beginner']!;
const why = (e: Exercise) => {
  const r = ineligibility(asIfApproved(e), P.ctx);
  if (r === 'missing_equipment') return `needs ${e.equipment.filter((alt) => !alt.some((x) => P.ctx.inventory.has(x))).map((alt) => alt.join('/')).join(' + ')}`;
  if (r === 'restriction_blocked') return `blocked by limit (${e.demandTags.filter((t) => ['heavy_bracing', 'breath_hold_risk', 'head_below_heart'].includes(t)).join(', ')})`;
  return r;
};
const MUSCLES: Target[] = ['chest', 'lats', 'upper_back', 'side_delts', 'rear_delts', 'front_delts', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs'];
const LOWER = ['squat', 'hinge', 'lunge', 'hip_extension', 'step_up'];
const out: string[] = [];
const rows = (label: string, match: (e: Exercise) => boolean) => {
  const cands = all.filter(match);
  const ok = cands.filter((e) => APPROVED.has(e.id) && ineligibility(approvedView.get(e.id)!, P.ctx) === null);
  const draftOk = cands.filter((e) => !APPROVED.has(e.id) && ineligibility(asIfApproved(e), P.ctx) === null);
  const blocked = cands.filter((e) => ineligibility(asIfApproved(e), P.ctx) !== null);
  out.push(`| ${label} | ${ok.map((e) => e.id).join(', ') || '**none**'} | ${draftOk.map((e) => `${e.id}${e.media.pose ? '' : ' (no picture)'} [${e.review.status}]`).join(', ') || '—'} | ${[...new Map(blocked.map((e) => [why(e), [] as string[]])).keys()].map((w) => `${w}: ${blocked.filter((e) => why(e) === w).length}`).join('; ') || '—'} |`);
};
out.push(`| Muscle / need | Approved and eligible | Eligible if approved (status) | Excluded for this profile (count by reason) |`, `|---|---|---|---|`);
for (const m of MUSCLES) rows(m, (e) => mainTargetsOf(e).includes(m) && !e.roles.every((r) => r === 'warmup'));
if (P.ctx.setting === 'gym') rows('lower-body anchor', (e) => e.roles.includes('anchor') && e.patterns.some((p) => LOWER.includes(p)));
rows('conditioning', (e) => e.roles.includes('conditioning'));
console.log(out.join('\n'));
// Lower anchors blocked by the limit, in detail.
if (P.ctx.restrictions.length) {
  console.log('\nLower-body anchors blocked by the limit:');
  for (const e of all.filter((e) => e.roles.includes('anchor') && e.patterns.some((p) => LOWER.includes(p)) && ineligibility(asIfApproved(e), P.ctx) === 'restriction_blocked')) console.log(`- ${e.id}: ${e.demandTags.join(', ')}`);
}
const plan = composeFromTemplate({ daysPerWeek: P.days, experience: P.experience, primaryGoal: 'muscle_gain', goals: P.goals, focusAreas: P.focus, gymCtx: P.ctx.setting === 'gym' ? P.ctx : null, homeCtx: P.ctx.setting === 'home' ? P.ctx : null, catalog: approvedView, sessionMinutes: P.mins });
const cov = weeklyCoverage(plan, approvedView, P.ctx.setting);
console.log(`\nStarter week (${P.days}×${P.mins}, approved only): ` + MUSCLES.map((m) => `${m} ${cov[m]?.direct ?? 0}×${cov[m]?.sessions ?? 0}`).join(', '));
console.log('Conditioning in plan:', plan.slots.flatMap((s) => s.items.filter((i) => i.role === 'conditioning').map((i) => i.homeExerciseId ?? i.gymExerciseId)).join(', ') || 'none');
if (process.env.DUMP) for (const s of plan.slots) console.log(`${s.name} (${s.estimatedMinutes ?? '?'}m): ` + s.items.map((i) => `${i.role}:${i.gymExerciseId ?? i.homeExerciseId}`).join(', '));
