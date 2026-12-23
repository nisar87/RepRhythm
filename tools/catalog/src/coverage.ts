/**
 * Coverage report for the v0.2 §4.4 matrix.
 *
 * Reads content/catalog/coverage-scenarios.json and every Exercise file under
 * content/catalog/**, then writes content/catalog/coverage-report.json and
 * content/catalog/COVERAGE.md.
 *
 * A scenario PASSES only with enough APPROVED + prescribable records (and
 * reviewed demand tags where its restriction requires them). Until review
 * starts, every scenario fails by design; the per-status counts show whether
 * the gap is "needs review" or "needs content".
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import {
  DemandTag,
  EquipmentId,
  Experience,
  Level,
  MovementPattern,
  RestrictionCode,
  Role,
  Setting,
  Target,
  equipmentSatisfied,
  isPrescribable,
  type Exercise,
} from '@reprhythm/contracts';
import { allRecords, loadCatalog } from './catalog-io.js';
import { latestRelease, overlay, readRelease } from './release.js';
import { EQUIPMENT_FAMILIES, equipmentFamily, type EquipmentFamily } from './families.js';
import { CATALOG_DIR, readJson, rel, writeJson } from './paths.js';

// ---------------------------------------------------------------------------
// Scenario fixture schema
// ---------------------------------------------------------------------------

export const Scenario = z.object({
  id: z.string(),
  priority: z.enum(['P0', 'P1', 'P2']),
  title: z.string(),
  setting: Setting,
  inventoryPreset: z.string(),
  experience: Experience,
  restrictions: z.array(RestrictionCode),
  intent: z.object({
    patterns: z.array(MovementPattern).optional(),
    targets: z.array(Target).optional(),
    requiredDemandTags: z.array(DemandTag).optional(),
  }),
  role: Role,
  minAlternatives: z.number().int().min(1),
  split: z.array(z.string()).optional(),
  notes: z.string().optional(),
});
export type Scenario = z.infer<typeof Scenario>;

export const ScenarioFile = z.object({
  version: z.literal(1),
  description: z.string(),
  experienceLevels: z.record(Experience, z.array(Level)),
  restrictionPolicies: z.record(
    z.string(),
    z.object({
      blocksDemandTags: z.array(DemandTag),
      requiresReviewedDemandTags: z.boolean(),
      status: z.string(),
      note: z.string().optional(),
    }),
  ),
  inventoryPresets: z.record(z.string(), z.object({ description: z.string(), equipment: z.array(EquipmentId) })),
  scenarios: z.array(Scenario),
});
export type ScenarioFile = z.infer<typeof ScenarioFile>;

const STATUSES = ['imported', 'draft', 'checked', 'approved'] as const;
type CountedStatus = (typeof STATUSES)[number];

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

export interface MatchContext {
  file: ScenarioFile;
}

/** Content match (ignores review state). Restrictions filter on the CURRENT demand tags. */
export function matchesScenario(e: Exercise, s: Scenario, ctx: MatchContext): boolean {
  if (e.review.status === 'rejected' || e.review.status === 'retired') return false;
  if (!e.settings.includes(s.setting)) return false;
  const preset = ctx.file.inventoryPresets[s.inventoryPreset];
  if (!preset) throw new Error(`scenario ${s.id}: unknown inventory preset ${s.inventoryPreset}`);
  if (!equipmentSatisfied(e.equipment, new Set(preset.equipment))) return false;
  const levels = ctx.file.experienceLevels[s.experience] ?? [];
  if (!levels.includes(e.level)) return false;
  if (!e.roles.includes(s.role)) return false;
  const pats = s.intent.patterns;
  if (pats && !pats.some((p) => e.patterns.includes(p))) return false;
  if (!pats?.includes('mobility') && e.patterns[0] === 'mobility' && s.role !== 'warmup') return false;
  if (s.intent.requiredDemandTags?.some((tag) => !e.demandTags.includes(tag))) return false;
  const tg = s.intent.targets;
  if (tg && !tg.some((t) => e.primaryTargets.includes(t))) return false;
  for (const r of s.restrictions) {
    const policy = ctx.file.restrictionPolicies[r];
    if (!policy) continue;
    if (e.demandTags.some((t) => policy.blocksDemandTags.includes(t))) return false;
  }
  return true;
}

/** Eligible for the pass check: approved, prescribable, and reviewed demand tags where required. */
export function eligibleForPass(e: Exercise, s: Scenario, ctx: MatchContext): boolean {
  if (!matchesScenario(e, s, ctx)) return false;
  if (!isPrescribable(e)) return false;
  const needsReview = s.restrictions.some((r) => ctx.file.restrictionPolicies[r]?.requiresReviewedDemandTags);
  return !(needsReview && !e.demandTagsReviewed);
}

export interface ScenarioResult {
  id: string;
  priority: Scenario['priority'];
  title: string;
  minAlternatives: number;
  matchingByStatus: Record<CountedStatus, number>;
  matchingAnyStatus: number;
  /** Distinct similarity groups among matches (proxy for genuinely different alternatives). */
  distinctSimilarityGroups: number;
  eligibleApprovedPrescribable: number;
  passes: boolean;
  diagnosis: 'pass' | 'needs_review' | 'needs_content' | 'accepted_gap';
  /** Why a failing scenario is accepted as a gap (SCENARIO_DECISIONS). */
  decision?: string;
  sampleIds: string[];
}

/**
 * Scenarios that cannot be met honestly with the scenario's kit, with the reviewed reason. They still count as
 * failing (passes stays false); the diagnosis says the gap is accepted rather than waiting for review or content.
 */
export const SCENARIO_DECISIONS: Record<string, { outcome: 'accepted'; reason: string }> = {
  p1_home_beginner_nojump_pull: {
    outcome: 'accepted',
    reason: 'With no equipment there is nothing to pull against: a row or pulldown needs a bar, band, suspension trainer or a fixture. Calling prone raises a pull would overstate them. Prone Y- and T-Raises (approved, no kit) give light upper-back work, and Why names the kit that would cover lats.',
  },
};

export function evaluateScenario(records: Exercise[], s: Scenario, ctx: MatchContext): ScenarioResult {
  const matching = records.filter((e) => matchesScenario(e, s, ctx));
  const byStatus = Object.fromEntries(STATUSES.map((st) => [st, 0])) as Record<CountedStatus, number>;
  for (const e of matching) if (e.review.status in byStatus) byStatus[e.review.status as CountedStatus]++;
  const eligible = matching.filter((e) => eligibleForPass(e, s, ctx)).length;
  const groups = new Set(matching.map((e) => e.similarityGroup)).size;
  const passes = eligible >= s.minAlternatives;
  const decision = passes ? undefined : SCENARIO_DECISIONS[s.id];
  return {
    id: s.id,
    priority: s.priority,
    title: s.title,
    minAlternatives: s.minAlternatives,
    matchingByStatus: byStatus,
    matchingAnyStatus: matching.length,
    distinctSimilarityGroups: groups,
    eligibleApprovedPrescribable: eligible,
    passes,
    diagnosis: passes ? 'pass' : decision ? 'accepted_gap' : groups >= s.minAlternatives ? 'needs_review' : 'needs_content',
    ...(decision ? { decision: decision.reason } : {}),
    sampleIds: matching.slice(0, 8).map((e) => e.id),
  };
}

// ---------------------------------------------------------------------------
// Pattern × equipment-family totals and gap list
// ---------------------------------------------------------------------------

/** Which primary targets make a pattern/target/equipment combo worth covering. */
export const PATTERN_TARGETS: Partial<Record<MovementPattern, Target[]>> = {
  squat: ['quads', 'glutes'],
  hinge: ['hamstrings', 'glutes'],
  lunge: ['quads', 'glutes'],
  step_up: ['quads', 'glutes'],
  // Hip extension is glute work. Hamstrings are primary under hinge and knee
  // flexion, and lower back stays secondary (audit 2026-12-20, 14 rows).
  hip_extension: ['glutes'],
  hip_abduction: ['glute_med'],
  hip_adduction: ['adductors'],
  knee_flexion: ['hamstrings'],
  knee_extension: ['quads'],
  calf_raise: ['calves'],
  horizontal_push: ['chest'],
  vertical_push: ['front_delts'],
  horizontal_pull: ['upper_back', 'lats'],
  vertical_pull: ['lats'],
  elbow_flexion: ['biceps'],
  elbow_extension: ['triceps'],
  wrist_flexion: ['forearms'],
  wrist_extension: ['forearms'],
  shoulder_raise: ['side_delts'],
  rear_delt: ['rear_delts'],
  shoulder_rotation: ['rear_delts'],
  scapular: ['traps'],
  core_anti_extension: ['abs'],
  core_flexion: ['abs'],
  core_rotation: ['obliques'],
  core_anti_rotation: ['obliques', 'abs'],
  core_lateral: ['obliques'],
  carry: ['forearms', 'traps', 'full_body'],
};

const ALL_STRENGTH: EquipmentFamily[] = ['barbell', 'dumbbell', 'kettlebell', 'cable', 'machine', 'mini_band', 'long_band', 'bodyweight'];
/** Equipment families that can sensibly train each pattern (so the gap list stays meaningful). */
export const PLAUSIBLE_FAMILIES: Partial<Record<MovementPattern, EquipmentFamily[]>> = {
  squat: ALL_STRENGTH,
  hinge: ['barbell', 'dumbbell', 'kettlebell', 'cable', 'long_band', 'bodyweight'],
  lunge: ['barbell', 'dumbbell', 'kettlebell', 'cable', 'mini_band', 'long_band', 'bodyweight'],
  step_up: ['barbell', 'dumbbell', 'kettlebell', 'mini_band', 'bodyweight'],
  hip_extension: ALL_STRENGTH,
  hip_abduction: ['cable', 'machine', 'mini_band', 'long_band', 'bodyweight'],
  hip_adduction: ['cable', 'machine', 'long_band', 'bodyweight'],
  knee_flexion: ['machine', 'cable', 'dumbbell', 'mini_band', 'long_band', 'bodyweight'],
  knee_extension: ['machine', 'cable', 'long_band', 'bodyweight'],
  calf_raise: ['barbell', 'dumbbell', 'machine', 'long_band', 'bodyweight'],
  horizontal_push: ['barbell', 'dumbbell', 'kettlebell', 'cable', 'machine', 'long_band', 'bodyweight'],
  vertical_push: ['barbell', 'dumbbell', 'kettlebell', 'cable', 'machine', 'long_band', 'bodyweight'],
  horizontal_pull: ['barbell', 'dumbbell', 'kettlebell', 'cable', 'machine', 'long_band', 'bodyweight'],
  vertical_pull: ['cable', 'machine', 'long_band', 'bodyweight'],
  elbow_flexion: ['barbell', 'dumbbell', 'kettlebell', 'cable', 'long_band'],
  elbow_extension: ['barbell', 'dumbbell', 'cable', 'long_band', 'bodyweight'],
  shoulder_raise: ['dumbbell', 'cable', 'machine', 'long_band'],
  rear_delt: ['dumbbell', 'cable', 'machine', 'mini_band', 'long_band'],
  shoulder_rotation: ['dumbbell', 'cable', 'mini_band', 'long_band'],
  scapular: ['barbell', 'dumbbell', 'cable', 'mini_band', 'bodyweight'],
  core_anti_extension: ['bodyweight', 'cable', 'long_band'],
  core_flexion: ['bodyweight', 'cable', 'machine'],
  core_rotation: ['cable', 'long_band', 'bodyweight'],
  core_anti_rotation: ['cable', 'long_band', 'bodyweight'],
  core_lateral: ['dumbbell', 'cable', 'bodyweight'],
  carry: ['dumbbell', 'kettlebell'],
};

export interface Gap {
  decision?: { outcome: 'not_applicable' | 'accepted' | 'open'; reason: string };
  pattern: MovementPattern;
  target: Target;
  equipmentFamily: EquipmentFamily;
  count: number;
  approved: number;
}

const active = (e: Exercise) => e.review.status !== 'rejected' && e.review.status !== 'retired';

export function patternFamilyTotals(records: Exercise[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const e of records.filter(active)) {
    const fam = equipmentFamily(e.equipment);
    for (const p of e.patterns) {
      out[p] ??= Object.fromEntries(EQUIPMENT_FAMILIES.map((f) => [f, 0]));
      out[p]![fam] = (out[p]![fam] ?? 0) + 1;
    }
  }
  return Object.fromEntries(Object.entries(out).sort((a, b) => a[0].localeCompare(b[0])));
}

/**
 * Reviewed decisions for combos that stay below two records, keyed
 * `pattern/target/family`. 'not_applicable': the combo is not a useful thing to
 * train that way, so it is not a gap. 'accepted': one option is enough, for the
 * reason given. 'open': still needed; the reason says what blocks it.
 */
export const GAP_DECISIONS: Record<string, { outcome: 'not_applicable' | 'accepted' | 'open'; reason: string }> = {
  'rear_delt/rear_delts/mini_band': { outcome: 'not_applicable', reason: 'A mini loop cannot stretch over the pull-apart range; Prone T-Raise needs no kit.' },
  'scapular/traps/mini_band': { outcome: 'not_applicable', reason: 'A mini loop gives shrugs or retraction no useful load; Prone Y-Raise needs no kit.' },
  'knee_flexion/hamstrings/dumbbell': { outcome: 'not_applicable', reason: 'A dumbbell held between the feet is not secure; Dumbbell Romanian Deadlift trains hamstrings.' },
  'horizontal_pull/lats/bodyweight': { outcome: 'not_applicable', reason: 'A row needs a fixture (bar, rings, suspension trainer, or a long band and anchor); those are listed as equipment.' },
  'carry/traps/dumbbell': { outcome: 'accepted', reason: "Farmer's Carry takes dumbbells or kettlebells; the suitcase carry is reviewed as an obliques move." },
  'carry/full_body/dumbbell': { outcome: 'accepted', reason: "Farmer's Carry takes dumbbells or kettlebells; a second dumbbell carry would be a near-duplicate." },
  'lunge/glutes/barbell': { outcome: 'accepted', reason: 'Dumbbell and kettlebell lunges cover the movement with less balance risk.' },
  'step_up/glutes/barbell': { outcome: 'accepted', reason: 'Dumbbell and kettlebell step-ups cover the movement with less balance risk.' },
  'hip_adduction/adductors/bodyweight': { outcome: 'accepted', reason: 'Side-lying adduction covers it; a Copenhagen plank needs a bench and is advanced.' },
  'knee_extension/quads/cable': { outcome: 'accepted', reason: 'Gyms with a cable usually have a leg extension machine; one cable option is enough.' },
  'knee_extension/quads/bodyweight': { outcome: 'accepted', reason: 'Seated extension plus squats and lunges cover quads; a reverse Nordic is advanced knee loading.' },
  'shoulder_rotation/rear_delts/mini_band': { outcome: 'accepted', reason: 'Mini-band external rotation covers it; rotator-cuff work is counted under rear delts, as in the imported records.' },
  'core_rotation/obliques/long_band': { outcome: 'accepted', reason: 'The figure has no torso rotation in either view, so a chop picture would show the wrong movement. Resisting rotation is the obliques\' main job: band and cable Pallof presses, bird dog and side plank cover them.' },
  'core_rotation/obliques/bodyweight': { outcome: 'accepted', reason: 'One option is enough: a second twist would need a picture of the torso turning, which the figure cannot draw. Side plank, bird dog and the Pallof presses cover oblique work.' },
};

export function findGaps(records: Exercise[], threshold = 2): Gap[] {
  const gaps: Gap[] = [];
  const act = records.filter(active);
  for (const [pattern, targets] of Object.entries(PATTERN_TARGETS) as Array<[MovementPattern, Target[]]>) {
    for (const fam of PLAUSIBLE_FAMILIES[pattern] ?? []) {
      for (const target of targets) {
        const m = act.filter((e) => e.patterns.includes(pattern) && e.primaryTargets.includes(target) && equipmentFamily(e.equipment) === fam);
        if (m.length < threshold && GAP_DECISIONS[`${pattern}/${target}/${fam}`]?.outcome !== 'not_applicable') {
          const decision = GAP_DECISIONS[`${pattern}/${target}/${fam}`];
          gaps.push({ pattern, target, equipmentFamily: fam, count: m.length, approved: m.filter((e) => e.review.status === 'approved').length, ...(decision ? { decision } : {}) });
        }
      }
    }
  }
  return gaps;
}

export function bandSummary(records: Exercise[]) {
  const act = records.filter(active);
  const hasAnchor = (e: Exercise) => e.equipment.some((g) => g.every((id) => id === 'door_anchor' || id === 'rated_anchor_point' || id === 'squat_rack'));
  const mini = act.filter((e) => equipmentFamily(e.equipment) === 'mini_band');
  const long = act.filter((e) => equipmentFamily(e.equipment) === 'long_band');
  const byPattern = (xs: Exercise[]) => {
    const m: Record<string, number> = {};
    for (const e of xs) for (const p of e.patterns) m[p] = (m[p] ?? 0) + 1;
    return m;
  };
  const longNoAnchor = long.filter((e) => !hasAnchor(e) && e.equipment.flat().every((id) => ['long_loop_band', 'tube_band_handles'].includes(id)));
  return {
    miniLoopBand: { total: mini.length, byPattern: byPattern(mini), ids: mini.map((e) => e.id) },
    longLoopBand: { total: long.length, byPattern: byPattern(long), ids: long.map((e) => e.id) },
    longBandWithoutAnchorOrOtherEquipment: { total: longNoAnchor.length, byPattern: byPattern(longNoAnchor), ids: longNoAnchor.map((e) => e.id) },
  };
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

export function buildReport(records: Exercise[], file: ScenarioFile) {
  const ctx = { file };
  const scenarios = file.scenarios.map((s) => evaluateScenario(records, s, ctx));
  const gaps = findGaps(records);
  const byStatus: Record<string, number> = {};
  for (const e of records) byStatus[e.review.status] = (byStatus[e.review.status] ?? 0) + 1;
  const summarize = (pri: string) => {
    const xs = scenarios.filter((s) => s.priority === pri);
    return {
      total: xs.length,
      passing: xs.filter((s) => s.passes).length,
      needsReview: xs.filter((s) => s.diagnosis === 'needs_review').length,
      needsContent: xs.filter((s) => s.diagnosis === 'needs_content').length,
      acceptedGap: xs.filter((s) => s.diagnosis === 'accepted_gap').length,
    };
  };
  return {
    records: { total: records.length, byStatus, prescribable: records.filter(isPrescribable).length },
    scenarioSummary: { P0: summarize('P0'), P1: summarize('P1'), P2: summarize('P2') },
    scenarios,
    patternByEquipmentFamily: patternFamilyTotals(records),
    loopBands: bandSummary(records),
    gaps: {
      threshold: 2,
      note: 'pattern × primary target × equipment family combos (plausible ones only) with fewer than 2 records of any status.',
      total: gaps.length,
      loopBandGaps: gaps.filter((g) => g.equipmentFamily === 'mini_band' || g.equipmentFamily === 'long_band'),
      otherGaps: gaps.filter((g) => g.equipmentFamily !== 'mini_band' && g.equipmentFamily !== 'long_band'),
    },
  };
}

const gapLine = (g: Gap) => `- \`${g.pattern}/${g.target}/${g.equipmentFamily}\` (${g.count})${g.decision ? ` — ${g.decision.outcome}: ${g.decision.reason}` : ''}`;

export function renderMarkdown(report: ReturnType<typeof buildReport>): string {
  const L: string[] = [];
  L.push('# Catalog coverage', '');
  L.push('Generated by `pnpm catalog:coverage` from `coverage-scenarios.json`. Do not edit by hand.', '');
  L.push(
    `Records: **${report.records.total}** (${Object.entries(report.records.byStatus).map(([k, v]) => `${k} ${v}`).join(', ')}); prescribable: **${report.records.prescribable}**.`,
    '',
  );
  L.push('A scenario passes only with enough approved, prescribable records (reviewed demand tags where a restriction needs them). Until review starts every scenario fails; the diagnosis column says whether review or new content is the blocker.', '');
  L.push('| Priority | Scenarios | Passing | Needs review | Needs content | Accepted gap |', '|---|---|---|---|---|---|');
  for (const [p, s] of Object.entries(report.scenarioSummary)) L.push(`| ${p} | ${s.total} | ${s.passing} | ${s.needsReview} | ${s.needsContent} | ${s.acceptedGap} |`);
  L.push('', '## Scenarios', '');
  L.push('| ID | Pri | Need | Any status | Imported | Draft | Checked | Approved+prescribable | Diagnosis |', '|---|---|---|---|---|---|---|---|---|');
  for (const s of report.scenarios) {
    const b = s.matchingByStatus;
    L.push(`| \`${s.id}\` | ${s.priority} | ${s.minAlternatives} | ${s.matchingAnyStatus} (${s.distinctSimilarityGroups} groups) | ${b.imported} | ${b.draft} | ${b.checked} | ${s.eligibleApprovedPrescribable} | ${s.diagnosis} |`);
  }
  const accepted = report.scenarios.filter((s) => s.decision);
  if (accepted.length) {
    L.push('', '### Accepted scenario gaps', '');
    for (const s of accepted) L.push(`- \`${s.id}\`: ${s.decision}`);
  }
  const lb = report.loopBands;
  L.push('', '## Loop bands', '');
  L.push(`- Mini loop band records: **${lb.miniLoopBand.total}** ${JSON.stringify(lb.miniLoopBand.byPattern)}`);
  L.push(`- Long loop band records: **${lb.longLoopBand.total}** ${JSON.stringify(lb.longLoopBand.byPattern)}`);
  L.push(`- Long band usable with no anchor and nothing else: **${lb.longBandWithoutAnchorOrOtherEquipment.total}** ${JSON.stringify(lb.longBandWithoutAnchorOrOtherEquipment.byPattern)}`);
  L.push('', `Loop-band gaps (< 2 records): ${report.gaps.loopBandGaps.length}`, '');
  L.push(report.gaps.loopBandGaps.map(gapLine).join('\n') || 'none');
  L.push('', `## Other gaps (< 2 records): ${report.gaps.otherGaps.length}`, '');
  L.push(report.gaps.otherGaps.map(gapLine).join('\n') || 'none');
  L.push('', '## Pattern × equipment family (all active statuses)', '');
  const fams = EQUIPMENT_FAMILIES;
  L.push(`| Pattern | ${fams.join(' | ')} |`, `|---|${fams.map(() => '---').join('|')}|`);
  for (const [p, row] of Object.entries(report.patternByEquipmentFamily)) L.push(`| ${p} | ${fams.map((f) => row[f] || '·').join(' | ')} |`);
  L.push('');
  return L.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = ScenarioFile.parse(readJson(join(CATALOG_DIR, 'coverage-scenarios.json')));
  for (const s of file.scenarios) {
    if (!file.inventoryPresets[s.inventoryPreset]) throw new Error(`scenario ${s.id}: unknown inventory preset ${s.inventoryPreset}`);
  }
  // Approvals live in the reviewed release (content/releases); repo files hold drafts.
  const relPath = latestRelease();
  const release = relPath ? readRelease(relPath) : null;
  const records = overlay(allRecords(loadCatalog()), release);
  const report = buildReport(records, file);
  writeJson(join(CATALOG_DIR, 'coverage-report.json'), report);
  writeFileSync(join(CATALOG_DIR, 'COVERAGE.md'), renderMarkdown(report));
  console.log(`coverage: ${records.length} records, ${file.scenarios.length} scenarios`);
  for (const [p, s] of Object.entries(report.scenarioSummary)) {
    console.log(`  ${p}: ${s.passing}/${s.total} pass (needs review ${s.needsReview}, needs content ${s.needsContent}, accepted gap ${s.acceptedGap})`);
  }
  console.log(`  gaps: ${report.gaps.total} (loop bands ${report.gaps.loopBandGaps.length})`);
  console.log(`  release: ${release ? `${release.release} (${release.count} approved)` : 'none'}`);
  // Release gate (B09): with --gate, every P0 scenario must pass on the approved release.
  if (process.argv.includes('--gate')) {
    const failing = report.scenarios.filter((s) => s.priority === 'P0' && s.diagnosis !== 'pass');
    if (failing.length) {
      console.error(`coverage gate: ${failing.length} P0 scenario(s) fail: ${failing.map((s) => s.id).join(', ')}`);
      process.exit(1);
    }
    console.log('coverage gate: all P0 scenarios pass');
  }
  console.log(`  → ${rel(join(CATALOG_DIR, 'coverage-report.json'))}, ${rel(join(CATALOG_DIR, 'COVERAGE.md'))}`);
}
