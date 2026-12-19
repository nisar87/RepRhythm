/**
 * Reproducible import of Free Exercise DB (text only) into canonical Exercise records.
 *
 *   pnpm --filter @reprhythm/catalog-tools import            # uses the pinned revision in fedb.lock.json
 *   pnpm --filter @reprhythm/catalog-tools import --update   # re-resolve `main`, re-pin, re-import
 *
 * The source JSON is public domain (Unlicense). Its images have unclear rights:
 * the `images` field is dropped and nothing under the source's images path is
 * ever fetched or referenced.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { Exercise } from '@reprhythm/contracts';
import { equipmentFamily } from './families.js';
import { FEDB_LICENSE, mapRecord, type FedbRecord } from './mapping.js';
import { CACHE_DIR, IMPORTED_DIR, TOOL_DIR, readJson, rel, writeJson } from './paths.js';

const REPO = 'yuhonas/free-exercise-db';
const FILE_PATH = 'dist/exercises.json';
const LOCK_PATH = join(TOOL_DIR, 'fedb.lock.json');

export interface FedbLock {
  repo: string;
  path: string;
  revision: string;
  sha256: string;
  url: string;
  license: string;
  records: number;
}

const rawUrl = (rev: string) => `https://raw.githubusercontent.com/${REPO}/${rev}/${FILE_PATH}`;

async function resolveMainRevision(): Promise<string> {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/commits/main`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'catalog-import' },
    });
    if (res.ok) {
      const body = (await res.json()) as { sha?: string };
      if (body.sha && /^[0-9a-f]{40}$/.test(body.sha)) return body.sha;
    }
    console.warn(`GitHub API returned ${res.status}; falling back to git ls-remote`);
  } catch (e) {
    console.warn(`GitHub API failed (${(e as Error).message}); falling back to git ls-remote`);
  }
  const out = execFileSync('git', ['ls-remote', `https://github.com/${REPO}.git`, 'refs/heads/main'], { encoding: 'utf8' });
  const sha = out.split(/\s+/)[0] ?? '';
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`could not resolve ${REPO}@main`);
  return sha;
}

async function fetchPinned(rev: string): Promise<Buffer> {
  mkdirSync(CACHE_DIR, { recursive: true });
  const cached = join(CACHE_DIR, `fedb-${rev}.json`);
  if (existsSync(cached)) return readFileSync(cached);
  const res = await fetch(rawUrl(rev));
  if (!res.ok) throw new Error(`download failed: ${res.status} ${rawUrl(rev)}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(cached, buf);
  return buf;
}

const sha256 = (buf: Buffer) => createHash('sha256').update(buf).digest('hex');

function countBy<T>(items: T[], key: (t: T) => string | string[]): Record<string, number> {
  const m: Record<string, number> = {};
  for (const it of items) {
    const k = key(it);
    for (const x of Array.isArray(k) ? k : [k]) m[x] = (m[x] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
}

export async function runImport(args: string[]): Promise<void> {
  const update = args.includes('--update');
  let lock: FedbLock | undefined = existsSync(LOCK_PATH) && !update ? readJson<FedbLock>(LOCK_PATH) : undefined;

  let buf: Buffer;
  if (!lock) {
    const revision = process.env.FEDB_REVISION ?? (await resolveMainRevision());
    buf = await fetchPinned(revision);
    const records = (JSON.parse(buf.toString('utf8')) as unknown[]).length;
    lock = { repo: REPO, path: FILE_PATH, revision, sha256: sha256(buf), url: rawUrl(revision), license: FEDB_LICENSE, records };
    writeJson(LOCK_PATH, lock);
    console.log(`pinned ${REPO}@${revision} sha256=${lock.sha256} → ${rel(LOCK_PATH)}`);
  } else {
    buf = await fetchPinned(lock.revision);
    const actual = sha256(buf);
    if (actual !== lock.sha256) {
      throw new Error(`sha256 mismatch for ${lock.url}: expected ${lock.sha256}, got ${actual}. Delete the cache or run with --update.`);
    }
  }

  const source = JSON.parse(buf.toString('utf8')) as FedbRecord[];
  const outcomes = source.map((r) => {
    // Drop images defensively before mapping: never imported or referenced.
    const { images: _images, ...text } = r;
    return mapRecord(text as FedbRecord, lock.revision);
  });

  // Resolve id collisions deterministically (source order is stable for a pinned revision).
  const seen = new Map<string, number>();
  for (const o of [...outcomes].sort((a, b) => (a.exercise.provenance.sourceId ?? '').localeCompare(b.exercise.provenance.sourceId ?? ''))) {
    const id = o.exercise.id;
    const k = (seen.get(id) ?? 0) + 1;
    seen.set(id, k);
    if (k > 1) {
      o.exercise.id = `${id.slice(0, 76)}_${k}`;
      o.warnings.push('id_collision_suffixed');
    }
  }

  const exercises: Exercise[] = [];
  const schemaErrors: Record<string, string> = {};
  for (const o of outcomes) {
    const parsed = Exercise.safeParse(o.exercise);
    if (parsed.success) exercises.push(parsed.data);
    else schemaErrors[o.exercise.id] = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  }
  if (Object.keys(schemaErrors).length) {
    console.error(JSON.stringify(schemaErrors, null, 2));
    throw new Error(`${Object.keys(schemaErrors).length} records failed Exercise.parse`);
  }
  exercises.sort((a, b) => a.id.localeCompare(b.id));
  outcomes.sort((a, b) => a.exercise.id.localeCompare(b.exercise.id));

  const warningsById: Record<string, string[]> = {};
  const unmapped: Record<string, number> = {};
  const warningCounts: Record<string, number> = {};
  for (const o of outcomes) {
    if (o.warnings.length) warningsById[o.exercise.id] = o.warnings;
    for (const w of o.warnings) warningCounts[w] = (warningCounts[w] ?? 0) + 1;
    for (const u of o.unmapped) unmapped[u] = (unmapped[u] ?? 0) + 1;
  }
  const sortCounts = (m: Record<string, number>) =>
    Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));

  const report = {
    source: {
      name: 'Free Exercise DB',
      repo: lock.repo,
      path: lock.path,
      revision: lock.revision,
      sha256: lock.sha256,
      url: lock.url,
      license: FEDB_LICENSE,
      imagesImported: false,
      note: 'Only the public-domain JSON text is imported. Source images have unclear rights and are never imported or referenced.',
    },
    counts: {
      total: exercises.length,
      withWarnings: Object.keys(warningsById).length,
      mobility: outcomes.filter((o) => o.mobility).length,
      outOfScope: outcomes.filter((o) => o.outOfScope).length,
      familyFromNameFallback: outcomes.filter((o) => o.familyFallback).length,
      bySourceCategory: countBy(source, (r) => r.category),
      byPrimaryPattern: countBy(exercises, (e) => e.patterns[0]!),
      byPattern: countBy(exercises, (e) => e.patterns),
      byEquipmentFamily: countBy(exercises, (e) => equipmentFamily(e.equipment)),
      bySetting: countBy(exercises, (e) => (e.settings.includes('home') ? 'gym+home' : 'gym_only')),
      byRole: countBy(exercises, (e) => e.roles),
      byLevel: countBy(exercises, (e) => e.level),
      byLoadType: countBy(exercises, (e) => e.load.type),
      byDemandTag: countBy(exercises, (e) => e.demandTags),
      similarityGroups: new Set(exercises.map((e) => e.similarityGroup)).size,
      families: new Set(exercises.map((e) => e.familyId)).size,
    },
    warningCounts: sortCounts(warningCounts),
    unmappedValues: sortCounts(unmapped),
    /** Stretching-only records: role 'warmup' + pattern 'mobility'; kept out of strength slots. */
    mobilityIds: outcomes.filter((o) => o.mobility).map((o) => o.exercise.id),
    /** Activities outside gym/home scope (swimming, strongman implements, …): recommend reject at review. */
    outOfScopeIds: outcomes.filter((o) => o.outOfScope).map((o) => o.exercise.id),
    warnings: warningsById,
  };

  writeJson(join(IMPORTED_DIR, 'fedb.json'), exercises);
  writeJson(join(IMPORTED_DIR, 'fedb.report.json'), report);
  console.log(`imported ${exercises.length} records from ${lock.repo}@${lock.revision.slice(0, 12)}`);
  console.log(`  warnings on ${report.counts.withWarnings} records; mobility ${report.counts.mobility}; out-of-scope ${report.counts.outOfScope}`);
  console.log(`  → ${rel(join(IMPORTED_DIR, 'fedb.json'))}, ${rel(join(IMPORTED_DIR, 'fedb.report.json'))}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runImport(process.argv.slice(2)).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
