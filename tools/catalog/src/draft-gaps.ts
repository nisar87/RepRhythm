/**
 * Ask Claude for DRAFT exercise variants that fill coverage gaps.
 *
 *   tsx src/draft-gaps.ts --batch bands-01 [--limit 8] [--per-gap 3] [--focus loop_bands|all] [--dry-run]
 *   tsx src/draft-gaps.ts --batch runtime-01 --runtime gaps.json [--dry-run]
 *
 * With --runtime, the gaps come from the app's runtime gap queue instead of the
 * coverage report: save the reviewer-queued gaps with
 *   curl -H "x-dev-key: …" $BASE/v1/dev/gaps?state=queued > gaps.json
 * Each gap is generalized (setting, kit category, role, movement, muscle);
 * gaps the catalog can already cover are listed for review instead of drafted.
 *
 * Reads content/catalog/coverage-report.json (run `coverage` first), sends one
 * request per gap with the gap description, controlled vocabularies (via the
 * JSON schema) and the names already in the catalog for that pattern, then:
 *  - validates every returned record with zod,
 *  - rejects duplicates by id or normalized name (catalog + this batch),
 *  - stamps status 'draft', provenance claude_draft (model + promptVersion),
 *    demandTagsReviewed=false, media {} (poses come later),
 *  - writes content/catalog/drafts/<batch>.json (+ <batch>.report.json).
 *
 * Only catalog content is sent. Nothing about users is ever included.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { Exercise, type MovementPattern, type Target } from '@reprhythm/contracts';
import { allRecords, loadCatalog } from './catalog-io.js';
import {
  assertCatalogOnly,
  callStructured,
  dryRunConfig,
  estimateTokens,
  jsonSchemaFor,
  resolveConfig,
  type ClaudeConfig,
} from './claude-client.js';
import { equipmentFamily, type EquipmentFamily } from './families.js';
import { CATALOG_DIR, DRAFTS_DIR, argValue, readJson, rel, writeJson } from './paths.js';
import { nameTokens } from './text.js';

export const DRAFT_PROMPT_VERSION = 'draft-gaps-v1';
export const DRAFT_LICENSE = 'RepRhythm original text (Claude-drafted, human-reviewed)';

/** What Claude fills in. Lifecycle/provenance/media are stamped locally. */
export const DraftExercise = Exercise.omit({ version: true, media: true, provenance: true, review: true });
export type DraftExercise = z.infer<typeof DraftExercise>;
const DraftEnvelope = z.object({ exercises: z.array(z.unknown()) });

export interface GapRequest {
  pattern: MovementPattern;
  target: Target;
  equipmentFamily: EquipmentFamily;
  count: number;
}

const FAMILY_HINT: Record<EquipmentFamily, string> = {
  barbell: 'a barbell (plus rack/bench as needed)',
  trap_bar: 'a trap bar',
  ez_bar: 'an EZ bar',
  smith: 'a Smith machine',
  dumbbell: 'dumbbells (bench optional)',
  kettlebell: 'kettlebells',
  machine: 'a specific selectorized or plate-loaded machine from the vocabulary',
  cable: 'a cable station / crossover / lat pulldown',
  mini_band: 'a MINI loop band (short loop worn around thighs, knees, ankles or feet) as the first equipment item',
  long_band: 'a LONG loop band (pull-up style superband) as the first equipment item; prefer variations that need NO anchor, and if an anchor is required add a separate group ["door_anchor","rated_anchor_point"]',
  suspension: 'a suspension trainer',
  cardio_machine: 'a cardio machine',
  other_implement: 'a medicine ball, stability ball, plate, sled or ab wheel',
  bodyweight: 'no equipment (empty equipment list) or only household support (wall, chair, step)',
};

export const SYSTEM_PROMPT = `You write exercise catalog entries for RepRhythm, a workout app used by the general public at home and in gyms.
Write accurate, conservative, plain-English content. You are drafting: a separate checker and a human reviewer will review every record.

Rules:
- Each record is ONE distinct exercise variation. Never return a renamed copy of an exercise listed as already existing; aliases are not variants.
- id: snake_case, 3-80 chars, descriptive (e.g. "mini_band_glute_bridge"). name: Title Case, <= 80 chars.
- equipment is an AND-list of OR-groups using only the vocabulary ids. [] means bodyweight only.
- patterns: 1-3, the first is the main pattern. primaryTargets: 1-4. secondaryTargets: up to 6, not repeating primary targets.
- roles: which session slots it can fill (anchor = heavy main lift; primary; secondary; accessory; warmup; conditioning).
- settings: include "home" only if every equipment group can be satisfied at home.
- execution.secondsPerRep: realistic seconds per rep (both sides for alternating). perSide true when a unilateral set is done on each side.
- load.type: external_kg / machine_kg / assisted_kg / band_level / bodyweight / none; increment in kg (or 1 band step).
- demandTags: list EVERY physical demand that plausibly applies (floor_transition, lying_supine, kneeling, jumping, overhead_loading, heavy_bracing, breath_hold_risk, deep_knee_flexion, wrist_extension_load, balance_demanding, etc.). When unsure, include the tag; over-tagging is safer than missing one. demandTagsReviewed must be false.
- similarityGroup: family-level group of near-interchangeable variations (e.g. "mini_band_glute_bridge"). familyId: the broader movement family (e.g. "glute_bridge").
- substitutions: leave empty.
- instructions.setup: 1-3 short sentences (<= 200 chars each) on how to get into position.
- instructions.cues: 2-3 concise coaching cues (<= 120 chars each), action-focused, no breath holding.
- instructions.mistakes: up to 3 common errors (<= 160 chars each).
- description: one sentence (<= 300 chars), no medical or therapeutic claims.
- level: beginner / intermediate / advanced, judged honestly.
Return JSON only, matching the schema.`;

export function buildUserPrompt(gap: GapRequest, perGap: number, existingNames: string[]): string {
  return [
    `Coverage gap: movement pattern "${gap.pattern}", primary target "${gap.target}", equipment family "${gap.equipmentFamily}" (currently ${gap.count} record(s)).`,
    `Draft ${perGap} distinct, commonly coached exercise variations that train this pattern and target using ${FAMILY_HINT[gap.equipmentFamily]}.`,
    'Prefer variations a beginner-to-intermediate trainee can do safely, and include at least one easier option.',
    '',
    `Exercises that already exist for this pattern (do NOT duplicate or rename these):`,
    existingNames.length ? existingNames.map((n) => `- ${n}`).join('\n') : '- (none)',
  ].join('\n');
}

/** Normalized-name key used for duplicate rejection. */
export function nameKey(name: string): string {
  return nameTokens(name).join(' ');
}

export function selectGaps(report: { gaps: { loopBandGaps: GapRequest[]; otherGaps: GapRequest[] } }, focus: string, limit: number): GapRequest[] {
  const list = focus === 'loop_bands' ? report.gaps.loopBandGaps : [...report.gaps.loopBandGaps, ...report.gaps.otherGaps];
  return [...list].sort((a, b) => a.count - b.count).slice(0, limit);
}

/** A generalized runtime gap as exported by GET /v1/dev/gaps. */
export interface RuntimeGap {
  key: string;
  scenario: { setting: 'gym' | 'home'; kit: string[]; pattern: MovementPattern; target: Target; cause: string };
}

/** Equipment each coarse kit category stands for (mirrors packages/planning/src/gaps.ts). */
const CATEGORY_ITEMS: Record<string, string[]> = {
  bodyweight: ['bodyweight', 'floor_mat', 'wall'],
  chair: ['chair'], step: ['step_or_box'], bench: ['flat_bench', 'adjustable_bench'],
  mini_band: ['mini_loop_band'], long_band: ['long_loop_band', 'tube_band_handles'], anchor: ['door_anchor', 'rated_anchor_point'],
  dumbbell: ['dumbbell'], kettlebell: ['kettlebell'], barbell: ['barbell', 'ez_bar', 'trap_bar', 'squat_rack', 'bench_press_station', 'weight_plate'],
  pullup_bar: ['pullup_bar'], dip_station: ['dip_station'], cable: ['cable_station', 'dual_cable_crossover', 'lat_pulldown'], suspension: ['suspension_trainer'],
  cardio: ['treadmill', 'stationary_bike', 'rowing_machine', 'elliptical', 'stair_climber', 'jump_rope'],
};
const MACHINE_ITEM = /machine|press$|^leg_|_curl$|pec_deck|hack_squat|smith|back_extension_bench|preacher_bench|landmine/;
const usableWith = (kit: string[]) => {
  const items = new Set(kit.flatMap((k) => CATEGORY_ITEMS[k] ?? []));
  const machines = kit.includes('machines');
  return (e: Exercise) => e.equipment.every((group) => group.some((id) => items.has(id) || (machines && MACHINE_ITEM.test(id))));
};

const KIT_FAMILY: [string, EquipmentFamily][] = [
  ['cable', 'cable'], ['machines', 'machine'], ['barbell', 'barbell'], ['dumbbell', 'dumbbell'], ['kettlebell', 'kettlebell'],
  ['long_band', 'long_band'], ['mini_band', 'mini_band'], ['suspension', 'suspension'],
];

/**
 * Turn runtime gaps into draft requests. Gaps where the catalog already holds
 * two or more variations for that pattern and muscle with any kit the person
 * had are not drafted: those need review or tagging, not new content. Otherwise
 * the draft uses the most capable kit they had.
 */
export function runtimeGapRequests(gaps: RuntimeGap[], existing: Exercise[]): { requests: (GapRequest & { key: string })[]; coveredByExisting: { key: string; ids: string[] }[] } {
  const requests: (GapRequest & { key: string })[] = [];
  const coveredByExisting: { key: string; ids: string[] }[] = [];
  const seen = new Set<string>();
  for (const g of gaps) {
    const { pattern, target, kit } = g.scenario;
    // Every kind of kit the person had counts: covered if any of them has two or more options.
    const usable = usableWith(kit);
    const families: EquipmentFamily[] = [...KIT_FAMILY.filter(([k]) => kit.includes(k)).map(([, f]) => f), 'bodyweight'];
    const matchFor = (fam: EquipmentFamily) => existing.filter((e) => e.patterns.includes(pattern) && (e.primaryTargets.includes(target) || e.secondaryTargets.includes(target)) && equipmentFamily(e.equipment) === fam && usable(e) && (g.scenario.setting === 'gym' || e.settings.includes('home')));
    const ranked = families.map((f) => ({ f, m: matchFor(f) })).sort((a, b) => b.m.length - a.m.length);
    const best = ranked[0]!;
    const fam = best.m.length >= 2 ? best.f : families[0]!;
    const matches = best.m.length >= 2 ? best.m : matchFor(fam);
    const tag = `${pattern}/${target}/${fam}`;
    if (seen.has(tag)) continue;
    seen.add(tag);
    if (matches.length >= 2) coveredByExisting.push({ key: g.key, ids: matches.map((m) => m.id).slice(0, 8) });
    else requests.push({ key: g.key, pattern, target, equipmentFamily: fam, count: matches.length });
  }
  return { requests, coveredByExisting };
}

export interface Rejection {
  id: string;
  name: string;
  reason: string;
}

/** Validate, de-duplicate and stamp Claude output into full draft Exercises. */
export function acceptDrafts(
  raw: unknown[],
  existing: Exercise[],
  batch: Exercise[],
  meta: { model: string; gap: GapRequest },
): { accepted: Exercise[]; rejected: Rejection[]; notes: string[] } {
  const ids = new Set([...existing, ...batch].map((e) => e.id));
  const names = new Set([...existing, ...batch].flatMap((e) => [e.name, ...e.aliases].map(nameKey)));
  const accepted: Exercise[] = [];
  const rejected: Rejection[] = [];
  const notes: string[] = [];
  for (const item of raw) {
    const d = DraftExercise.safeParse(item);
    const label = { id: String((item as { id?: unknown })?.id ?? '?'), name: String((item as { name?: unknown })?.name ?? '?') };
    if (!d.success) {
      rejected.push({ ...label, reason: `schema: ${d.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}` });
      continue;
    }
    const key = nameKey(d.data.name);
    if (ids.has(d.data.id)) {
      rejected.push({ ...label, reason: 'duplicate id' });
      continue;
    }
    if (names.has(key)) {
      rejected.push({ ...label, reason: 'duplicate name (normalized)' });
      continue;
    }
    const full = Exercise.parse({
      ...d.data,
      version: 1,
      demandTagsReviewed: false,
      substitutions: [],
      media: {},
      provenance: { source: 'claude_draft', license: DRAFT_LICENSE, draftedBy: meta.model, promptVersion: DRAFT_PROMPT_VERSION },
      review: { status: 'draft' },
    });
    const fam = equipmentFamily(full.equipment);
    if (fam !== meta.gap.equipmentFamily) notes.push(`${full.id}: equipment family ${fam} ≠ requested ${meta.gap.equipmentFamily}`);
    if (!full.patterns.includes(meta.gap.pattern)) notes.push(`${full.id}: pattern ${meta.gap.pattern} missing`);
    ids.add(full.id);
    names.add(key);
    accepted.push(full);
  }
  return { accepted, rejected, notes };
}

async function main(args: string[]): Promise<void> {
  const dry = args.includes('--dry-run');
  const batchName = argValue(args, '--batch') ?? 'batch-01';
  if (!/^[a-z0-9][a-z0-9_-]{1,40}$/.test(batchName)) throw new Error('--batch must be a short slug');
  const limit = Number(argValue(args, '--limit') ?? 8);
  const perGap = Number(argValue(args, '--per-gap') ?? 3);
  const focus = argValue(args, '--focus') ?? 'loop_bands';

  const existing = allRecords(loadCatalog());
  const runtimePath = argValue(args, '--runtime');
  let gaps: GapRequest[];
  if (runtimePath) {
    const file = readJson(runtimePath) as { items: RuntimeGap[] };
    const r = runtimeGapRequests(file.items, existing);
    for (const c of r.coveredByExisting) console.log(`covered by existing records (review/tag instead): ${c.key} → ${c.ids.join(', ')}`);
    gaps = r.requests.slice(0, limit);
    console.log(`runtime gaps: ${file.items.length}, to draft: ${gaps.length}. After review, mark them with POST /v1/dev/gaps/state {key, state: 'draft_created'}:`);
    for (const g of r.requests.slice(0, limit)) console.log(`  ${g.key}`);
  } else {
    const reportPath = join(CATALOG_DIR, 'coverage-report.json');
    if (!existsSync(reportPath)) throw new Error('coverage-report.json missing: run the coverage script first');
    gaps = selectGaps(readJson(reportPath), focus, limit);
  }
  const outPath = join(DRAFTS_DIR, `${batchName}.json`);
  const prior = existsSync(outPath) ? z.array(Exercise).parse(readJson(outPath)) : [];
  const existingOther = existing.filter((e) => !prior.some((p) => p.id === e.id));

  const schema = jsonSchemaFor(z.object({ exercises: z.array(DraftExercise) }));
  const cfg: ClaudeConfig = dry ? dryRunConfig() : resolveConfig();
  const batch: Exercise[] = [...prior];
  const rejected: Array<Rejection & { gap: string }> = [];
  const notes: string[] = [];
  let estIn = 0;

  for (const gap of gaps) {
    const sameNames = existing.filter((e) => e.patterns.includes(gap.pattern)).map((e) => e.name).sort();
    const user = buildUserPrompt(gap, perGap, [...sameNames, ...batch.filter((e) => e.patterns.includes(gap.pattern)).map((e) => e.name)]);
    assertCatalogOnly({ user, gap });
    const tokens = estimateTokens(SYSTEM_PROMPT) + estimateTokens(user) + estimateTokens(JSON.stringify(schema));
    estIn += tokens;
    const tag = `${gap.pattern}/${gap.target}/${gap.equipmentFamily}`;
    if (dry) {
      console.log(`\n=== ${tag} (≈${tokens} input tokens) ===\n${user}`);
      continue;
    }
    console.log(`drafting ${tag} …`);
    const res = await callStructured(cfg, { system: SYSTEM_PROMPT, user, schema, maxTokens: 16000 }, DraftEnvelope);
    const out = acceptDrafts(res.data.exercises, existingOther, batch, { model: res.model, gap });
    batch.push(...out.accepted);
    rejected.push(...out.rejected.map((r) => ({ ...r, gap: tag })));
    notes.push(...out.notes);
    console.log(`  accepted ${out.accepted.length}, rejected ${out.rejected.length}`);
  }

  if (dry) {
    console.log(`\n--- dry run: model ${cfg.model} via ${cfg.mode} (${cfg.url}) ---`);
    console.log(`system prompt ≈${estimateTokens(SYSTEM_PROMPT)} tokens; schema ≈${estimateTokens(JSON.stringify(schema))} tokens`);
    console.log(`${gaps.length} request(s), ≈${estIn} input tokens total; output ≈${gaps.length * perGap * 700} tokens (≈700/record)`);
    console.log(`\nSYSTEM PROMPT:\n${SYSTEM_PROMPT}`);
    return;
  }
  batch.sort((a, b) => a.id.localeCompare(b.id));
  writeJson(outPath, batch);
  writeJson(join(DRAFTS_DIR, `${batchName}.report.json`), { promptVersion: DRAFT_PROMPT_VERSION, model: cfg.model, gaps, rejected, notes });
  console.log(`wrote ${batch.length} drafts → ${rel(outPath)} (${rejected.length} rejected)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
