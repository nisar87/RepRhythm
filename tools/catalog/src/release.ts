/**
 * Catalog releases: the reviewed, approved records that a database serves,
 * kept in the repo so a new environment can be seeded and a bad release
 * rolled back (spec §4.1, §4.3 step 6, B18).
 *
 *   tsx src/release.ts export <d1-result.json>        write content/releases/catalog-r<revision>.json
 *       <d1-result.json> is `wrangler d1 execute --json` output of
 *       SELECT id, version, data FROM catalog_exercises WHERE status = 'approved'
 *       followed by SELECT value FROM catalog_meta WHERE key = 'revision'.
 *   tsx src/release.ts sql <release.json> [--replace]  SQL that loads the release into a database
 *       --replace also retires approved records the release does not hold (rollback).
 *   tsx src/release.ts check <release.json>            validate a release file
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Exercise, isPrescribable } from '@reprhythm/contracts';
import { REPO_ROOT } from './paths.js';

export const RELEASES_DIR = join(REPO_ROOT, 'content', 'releases');

export interface Release {
  release: string;
  createdAt: string;
  source: string;
  count: number;
  /** sha256 of the canonical records JSON, so a seeded database can be compared. */
  digest: string;
  records: Exercise[];
}

const digestOf = (records: unknown[]) => createHash('sha256').update(JSON.stringify(records)).digest('hex');

/** Every record must be approved and prescribable; ids unique. Returns problems, empty when valid. */
export function checkRelease(r: Release): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const e of r.records) {
    if (seen.has(e.id)) problems.push(`${e.id}: duplicate`);
    seen.add(e.id);
    if (e.review.status !== 'approved') problems.push(`${e.id}: status ${e.review.status}`);
    else if (!isPrescribable(e)) problems.push(`${e.id}: approved but not prescribable (media or instructions missing)`);
    // Limits filter on demand tags; an approved record must have had them checked by a reviewer.
    if (!e.demandTagsReviewed) problems.push(`${e.id}: demand tags not reviewed`);
  }
  if (r.count !== r.records.length) problems.push(`count ${r.count} ≠ ${r.records.length} records`);
  if (r.digest !== digestOf(r.records)) problems.push('digest does not match the records');
  return problems;
}

export function readRelease(path: string): Release {
  const raw = JSON.parse(readFileSync(path, 'utf8')) as Release;
  return { ...raw, records: raw.records.map((x) => Exercise.parse(x)) };
}

export function latestRelease(dir = RELEASES_DIR): string | null {
  let names: string[] = [];
  try { names = readdirSync(dir).filter((f) => /^catalog-r\d+\.json$/.test(f)); } catch { return null; }
  names.sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]));
  return names.length ? join(dir, names[names.length - 1]!) : null;
}

/** Repo records with the release laid over them: a release record wins when it is the same or a newer version. */
export function overlay(repo: Exercise[], release: Release | null): Exercise[] {
  if (!release) return repo;
  const rel = new Map(release.records.map((e) => [e.id, e]));
  const out = repo.map((e) => {
    const r = rel.get(e.id);
    return r && r.version >= e.version ? r : e;
  });
  const ids = new Set(repo.map((e) => e.id));
  return [...out, ...release.records.filter((e) => !ids.has(e.id))];
}

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** SQL loading a release. Never touches a newer version already in the database unless replacing. */
export function releaseSql(r: Release, replace: boolean, now = new Date().toISOString()): string {
  const L: string[] = [];
  for (const e of r.records) {
    const data = JSON.stringify(e);
    L.push(
      `INSERT INTO catalog_exercises (id, version, status, source, data, flagged, priority, updated_at) VALUES (${q(e.id)}, ${e.version}, 'approved', ${q(e.provenance?.source ?? 'starter')}, ${q(data)}, 0, 100, ${q(now)})`
        + ` ON CONFLICT(id) DO UPDATE SET version = excluded.version, status = 'approved', data = excluded.data, updated_at = excluded.updated_at`
        + (replace ? ';' : ` WHERE catalog_exercises.version <= excluded.version;`),
    );
  }
  if (replace) {
    L.push(`UPDATE catalog_exercises SET status = 'retired', updated_at = ${q(now)} WHERE status = 'approved' AND id NOT IN (${r.records.map((e) => q(e.id)).join(', ') || "''"});`);
  }
  L.push(`INSERT INTO catalog_meta (key, value) VALUES ('release', ${q(r.release)}) ON CONFLICT(key) DO UPDATE SET value = excluded.value;`);
  L.push("UPDATE catalog_meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'revision';");
  return L.join('\n') + '\n';
}

export function buildRelease(rows: { id: string; version: number; data: string }[], revision: string, source: string, createdAt = new Date().toISOString()): Release {
  const records = rows
    .map((row) => Exercise.parse(JSON.parse(row.data)))
    .filter((e) => e.review.status === 'approved')
    .sort((a, b) => a.id.localeCompare(b.id));
  return { release: `catalog-r${revision}`, createdAt, source, count: records.length, digest: digestOf(records), records };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, file, ...rest] = process.argv.slice(2);
  if (cmd === 'export' && file) {
    const res = JSON.parse(readFileSync(file, 'utf8')) as { results: Record<string, unknown>[] }[];
    const rows = res[0]!.results as { id: string; version: number; data: string }[];
    const revision = String((res[1]?.results[0] as { value?: string } | undefined)?.value ?? '0');
    const r = buildRelease(rows, revision, 'staging');
    const problems = checkRelease(r);
    if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
    const out = join(RELEASES_DIR, `${r.release}.json`);
    writeFileSync(out, JSON.stringify(r, null, 2) + '\n');
    console.log(`${r.release}: ${r.count} approved records → ${out}`);
  } else if (cmd === 'sql' && file) {
    const r = readRelease(file);
    const problems = checkRelease(r);
    if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
    process.stdout.write(releaseSql(r, rest.includes('--replace')));
  } else if (cmd === 'check' && file) {
    const problems = checkRelease(readRelease(file));
    if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
    console.log('release OK');
  } else {
    console.error('usage: release.ts export <d1.json> | sql <release.json> [--replace] | check <release.json>');
    process.exit(2);
  }
}
