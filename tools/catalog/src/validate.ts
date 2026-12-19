/**
 * Validates every Exercise file under content/catalog/**:
 *  - schema (Exercise.parse), including equipment ids and pose schema
 *  - unique ids across all files
 *  - substitution targets exist (warning), no self-substitution (error)
 *  - pose validity when present (reported separately with PoseSet for clearer messages)
 * Prints a summary; exits non-zero on errors.
 */
import { EQUIPMENT, PoseSet, isPrescribable, type Exercise } from '@reprhythm/contracts';
import { loadCatalog, type LoadedFile } from './catalog-io.js';
import { readJson, rel } from './paths.js';

export interface ValidationResult {
  errors: string[];
  warnings: string[];
  files: Array<{ file: string; records: number; errors: number }>;
  byStatus: Record<string, number>;
  prescribable: number;
  total: number;
}

const EQUIPMENT_SET = new Set<string>(EQUIPMENT);

export function validateFiles(files: LoadedFile[]): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const seen = new Map<string, string>();
  const all: Array<{ e: Exercise; file: string }> = [];

  for (const f of files) {
    const file = rel(f.path);
    for (const err of f.errors) errors.push(`${file}: ${err}`);
    // Re-check raw equipment ids / pose for friendlier messages on records that failed the schema.
    if (f.errors.length) {
      let raw: unknown;
      try {
        raw = readJson(f.path);
      } catch {
        raw = [];
      }
      if (Array.isArray(raw)) {
        for (const item of raw as Array<Record<string, unknown>>) {
          const id = String(item?.id ?? '?');
          const eq = item?.equipment;
          if (Array.isArray(eq)) {
            for (const g of eq) for (const x of Array.isArray(g) ? g : []) {
              if (!EQUIPMENT_SET.has(String(x))) errors.push(`${file}: ${id}: unknown equipment id "${String(x)}"`);
            }
          }
          const pose = (item?.media as Record<string, unknown> | undefined)?.pose;
          if (pose !== undefined) {
            const p = PoseSet.safeParse(pose);
            if (!p.success) errors.push(`${file}: ${id}: invalid pose: ${p.error.issues.slice(0, 3).map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
          }
        }
      }
    }
    for (const e of f.records) {
      const prev = seen.get(e.id);
      if (prev) errors.push(`duplicate id "${e.id}" in ${file} (first seen in ${prev})`);
      else seen.set(e.id, file);
      all.push({ e, file });
    }
  }

  for (const { e, file } of all) {
    for (const s of e.substitutions) {
      if (s.to === e.id) errors.push(`${file}: ${e.id}: substitutes itself`);
      else if (!seen.has(s.to)) warnings.push(`${file}: ${e.id}: substitution target "${s.to}" not found`);
    }
    if (e.media.pose && !e.media.pose.motionChecked && e.review.status === 'approved') {
      warnings.push(`${file}: ${e.id}: approved but pose motion not checked`);
    }
    if (e.review.status === 'approved' && !e.demandTagsReviewed) {
      warnings.push(`${file}: ${e.id}: approved but demand tags not reviewed`);
    }
  }

  const byStatus: Record<string, number> = {};
  for (const { e } of all) byStatus[e.review.status] = (byStatus[e.review.status] ?? 0) + 1;
  return {
    errors,
    warnings,
    files: files.map((f) => ({ file: rel(f.path), records: f.records.length, errors: f.errors.length })),
    byStatus,
    prescribable: all.filter(({ e }) => isPrescribable(e)).length,
    total: all.length,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = validateFiles(loadCatalog());
  console.log('Catalog validation');
  for (const f of res.files) console.log(`  ${f.file}: ${f.records} valid records${f.errors ? `, ${f.errors} errors` : ''}`);
  console.log(`  total ${res.total} | by status ${JSON.stringify(res.byStatus)} | prescribable ${res.prescribable}`);
  const maxShow = 40;
  if (res.warnings.length) {
    console.log(`\n${res.warnings.length} warning(s):`);
    for (const w of res.warnings.slice(0, maxShow)) console.log(`  warn  ${w}`);
    if (res.warnings.length > maxShow) console.log(`  … ${res.warnings.length - maxShow} more`);
  }
  if (res.errors.length) {
    console.log(`\n${res.errors.length} error(s):`);
    for (const e of res.errors.slice(0, maxShow)) console.log(`  error ${e}`);
    if (res.errors.length > maxShow) console.log(`  … ${res.errors.length - maxShow} more`);
    process.exit(1);
  }
  console.log('\nOK');
}
