/**
 * Independent second-pass check of catalog records by Claude.
 *
 *   tsx src/autocheck.ts [--file content/catalog/drafts/bands-01.json] [--status draft] [--ids a,b] [--limit 20] [--chunk 5] [--dry-run]
 *
 * For each record Claude returns {verdict, confidence, issues}; the result is
 * written into review.autoCheck (with model, promptVersion, checkedAt).
 * Records with verdict "pass" move to status "checked"; flagged ones keep
 * their status so a human sees the issues first. Nothing is ever approved here.
 *
 * The checker prompt is deliberately separate from the drafting prompt and asks
 * for: form accuracy, equipment/setup consistency, conservative demand tags,
 * cue quality and duplicates. Only catalog content is sent.
 */
import { join } from 'node:path';
import { z } from 'zod';
import { AutoCheck, Exercise, ReviewStatus } from '@reprhythm/contracts';
import { allRecords, loadCatalog } from './catalog-io.js';
import {
  assertCatalogOnly,
  callStructured,
  dryRunConfig,
  estimateTokens,
  jsonSchemaFor,
  resolveConfig,
} from './claude-client.js';
import { DRAFTS_DIR, REPO_ROOT, argValue, listJsonFiles, readJson, rel, writeJson, isExerciseFile } from './paths.js';

export const AUTOCHECK_PROMPT_VERSION = 'autocheck-v1';

export const CheckResult = z.object({
  id: z.string(),
  verdict: z.enum(['pass', 'flag']),
  confidence: z.number().min(0).max(1),
  issues: z.array(z.string().max(240)).max(12),
});
export type CheckResult = z.infer<typeof CheckResult>;
const CheckEnvelope = z.object({ results: z.array(CheckResult) });

export const CHECK_SYSTEM_PROMPT = `You are an independent reviewer of exercise catalog records for RepRhythm, a workout app for the general public.
Another model drafted (or a script imported) these records. Check each one critically and report problems; do not rewrite it.

For each record check:
1. Form accuracy: setup, cues and mistakes describe the movement correctly and safely; nothing contradicts standard coaching.
2. Equipment/setup consistency: the equipment expression (AND of OR-groups, [] = bodyweight) contains everything the setup needs and nothing it doesn't; settings (gym/home) and load type match the equipment.
3. Demand tags (be conservative): list every MISSING tag that plausibly applies (e.g. floor_transition, lying_supine, lying_prone, kneeling, jumping, high_impact, overhead_loading, spinal_axial_loading, heavy_bracing, breath_hold_risk, head_below_heart, deep_knee_flexion, deep_hip_flexion, wrist_extension_load, grip_intensive, balance_demanding). A missing tag is a flag. An extra tag is only a minor note.
4. Cue quality: 2-3 concise, actionable cues; no breath holding, no medical claims, no unsafe advice; patterns, targets, roles and level are sensible.
5. Duplicates: whether the record is the same exercise as one of the listed existing names (an alias, not a distinct variant).

verdict "pass" only if there are no material issues; otherwise "flag". confidence is 0-1 that the record is accurate and safe as written.
Each issue is one short sentence (<= 240 chars) starting with the field, e.g. "demandTags: missing floor_transition (starts lying on the floor)".
Return JSON only, one result per record id, matching the schema.`;

/** Only the fields a checker needs (keeps prompts small; never includes user data). */
export function checkPayload(e: Exercise) {
  return {
    id: e.id,
    name: e.name,
    aliases: e.aliases,
    description: e.description,
    patterns: e.patterns,
    primaryTargets: e.primaryTargets,
    secondaryTargets: e.secondaryTargets,
    equipment: e.equipment,
    settings: e.settings,
    roles: e.roles,
    level: e.level,
    execution: e.execution,
    load: e.load,
    demandTags: e.demandTags,
    similarityGroup: e.similarityGroup,
    instructions: e.instructions,
  };
}

export function buildCheckPrompt(records: Exercise[], catalog: Exercise[]): string {
  const blocks = records.map((e) => {
    const similar = catalog
      .filter((o) => o.id !== e.id && (o.similarityGroup === e.similarityGroup || o.familyId === e.familyId))
      .map((o) => o.name)
      .slice(0, 25);
    return `RECORD ${e.id}\n${JSON.stringify(checkPayload(e))}\nExisting exercises in the same family: ${similar.length ? similar.join('; ') : '(none)'}`;
  });
  return `Check these ${records.length} record(s):\n\n${blocks.join('\n\n')}`;
}

export function applyCheck(e: Exercise, r: CheckResult, meta: { model: string; checkedAt: string }): Exercise {
  const autoCheck = AutoCheck.parse({ ...r, model: meta.model, promptVersion: AUTOCHECK_PROMPT_VERSION, checkedAt: meta.checkedAt });
  const status = r.verdict === 'pass' && (e.review.status === 'draft' || e.review.status === 'imported') ? 'checked' : e.review.status;
  return Exercise.parse({ ...e, review: { ...e.review, status, autoCheck } });
}

async function main(args: string[]): Promise<void> {
  const dry = args.includes('--dry-run');
  const status = ReviewStatus.parse(argValue(args, '--status') ?? 'draft');
  const ids = argValue(args, '--ids')?.split(',').filter(Boolean);
  const limit = Number(argValue(args, '--limit') ?? 20);
  const chunk = Math.max(1, Math.min(10, Number(argValue(args, '--chunk') ?? 5)));
  const fileArg = argValue(args, '--file');
  const files = fileArg ? [join(REPO_ROOT, fileArg)] : listJsonFiles(DRAFTS_DIR).filter(isExerciseFile);
  const catalog = allRecords(loadCatalog());
  const schema = jsonSchemaFor(CheckEnvelope);
  const cfg = dry ? dryRunConfig() : resolveConfig();
  let remaining = limit;
  let estIn = 0;

  for (const path of files) {
    if (remaining <= 0) break;
    const records = z.array(Exercise).parse(readJson(path));
    const todo = records.filter((e) => (ids ? ids.includes(e.id) : e.review.status === status && !e.review.autoCheck)).slice(0, remaining);
    remaining -= todo.length;
    if (!todo.length) continue;
    const byId = new Map(records.map((e) => [e.id, e]));
    for (let i = 0; i < todo.length; i += chunk) {
      const part = todo.slice(i, i + chunk);
      const user = buildCheckPrompt(part, catalog);
      assertCatalogOnly(part.map(checkPayload));
      const tokens = estimateTokens(CHECK_SYSTEM_PROMPT) + estimateTokens(user) + estimateTokens(JSON.stringify(schema));
      estIn += tokens;
      if (dry) {
        console.log(`\n=== ${rel(path)}: ${part.map((e) => e.id).join(', ')} (≈${tokens} input tokens) ===\n${user}`);
        continue;
      }
      const res = await callStructured(cfg, { system: CHECK_SYSTEM_PROMPT, user, schema, maxTokens: 8000 }, CheckEnvelope);
      const checkedAt = new Date().toISOString();
      for (const r of res.data.results) {
        const e = byId.get(r.id);
        if (!e || !part.some((p) => p.id === r.id)) {
          console.warn(`  ignoring result for unexpected id ${r.id}`);
          continue;
        }
        byId.set(r.id, applyCheck(e, r, { model: res.model, checkedAt }));
        console.log(`  ${r.id}: ${r.verdict} (${r.confidence})${r.issues.length ? ` — ${r.issues.length} issue(s)` : ''}`);
      }
      const missing = part.filter((p) => !res.data.results.some((r) => r.id === p.id));
      if (missing.length) console.warn(`  no result for: ${missing.map((m) => m.id).join(', ')}`);
    }
    if (!dry) {
      writeJson(path, [...byId.values()].sort((a, b) => a.id.localeCompare(b.id)));
      console.log(`updated ${rel(path)}`);
    }
  }
  if (dry) {
    console.log(`\n--- dry run: model ${cfg.model} via ${cfg.mode} (${cfg.url}); ≈${estIn} input tokens total ---`);
    console.log(`\nSYSTEM PROMPT:\n${CHECK_SYSTEM_PROMPT}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
