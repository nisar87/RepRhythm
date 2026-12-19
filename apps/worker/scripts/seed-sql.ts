/**
 * Turns exercise JSON files into SQL for `wrangler d1 execute --file`.
 * Usage: tsx scripts/seed-sql.ts out.sql file1.json [file2.json ...]
 * Files may hold an array of Exercise or { exercises: [...] }.
 * Records already reviewed by a human are never overwritten.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { Exercise } from '@reprhythm/contracts';

const [out, ...files] = process.argv.slice(2);
if (!out || files.length === 0) throw new Error('usage: seed-sql out.sql files...');
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const lines: string[] = [];
const now = new Date().toISOString();
let ok = 0;
let bad = 0;
for (const f of files) {
  const raw = JSON.parse(readFileSync(f, 'utf8')) as unknown;
  const list = (Array.isArray(raw) ? raw : ((raw as { exercises?: unknown[] }).exercises ?? [])) as unknown[];
  for (const item of list) {
    const r = Exercise.safeParse(item);
    if (!r.success) {
      bad++;
      console.error(`${f}: ${(item as { id?: string }).id ?? '?'}: ${r.error.issues[0]?.path.join('.')} ${r.error.issues[0]?.message}`);
      continue;
    }
    const e = r.data;
    const flagged = e.review.autoCheck?.verdict === 'flag' ? 1 : 0;
    lines.push(
      `INSERT INTO catalog_exercises (id, version, status, source, data, flagged, priority, updated_at) VALUES (${q(e.id)}, ${e.version}, ${q(e.review.status)}, ${q(e.provenance.source)}, ${q(JSON.stringify(e))}, ${flagged}, 100, ${q(now)}) ON CONFLICT(id) DO UPDATE SET version = excluded.version, status = excluded.status, source = excluded.source, data = excluded.data, flagged = excluded.flagged, updated_at = excluded.updated_at WHERE catalog_exercises.status NOT IN ('approved','rejected','retired');`,
    );
    ok++;
  }
}
lines.push("UPDATE catalog_meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'revision';");
writeFileSync(out, lines.join('\n') + '\n');
console.log(`wrote ${ok} exercises to ${out}${bad ? `, skipped ${bad} invalid` : ''}`);
