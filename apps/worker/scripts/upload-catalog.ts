/**
 * Uploads exercise files to a deployed Worker's dev upsert route, with review
 * priority (lower = sooner): exercises the templates use and main lifts first.
 * Human decisions on the server are never overwritten.
 * BASE=... DEV_TOOLS_KEY=... tsx scripts/upload-catalog.ts files...
 */
import { readFileSync } from 'node:fs';
import { Exercise } from '@reprhythm/contracts';

const BASE = process.env.BASE!;
const KEY = process.env.DEV_TOOLS_KEY!;
const templates = readFileSync(new URL('../../../packages/planning/src/templates.ts', import.meta.url), 'utf8');
const used = new Set([...templates.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]!));

const items = process.argv.slice(2).flatMap((f) => (JSON.parse(readFileSync(f, 'utf8')) as unknown[]).map((x) => Exercise.parse(x))).map((e) => {
  let priority = 100;
  if (used.has(e.id)) priority -= 40;
  if (e.roles.includes('anchor') || e.roles.includes('primary')) priority -= 20;
  const ac = e.review.autoCheck;
  if (ac) priority -= Math.round((1 - ac.confidence) * 20);
  return { exercise: e, flagged: ac?.verdict === 'flag', priority: Math.max(0, priority) };
});
let written = 0;
for (let i = 0; i < items.length; i += 40) {
  const res = await fetch(`${BASE}/v1/dev/catalog/upsert`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-dev-key': KEY }, body: JSON.stringify({ items: items.slice(i, i + 40) }) });
  const j = (await res.json()) as { written?: number; error?: unknown };
  if (!res.ok) throw new Error(JSON.stringify(j));
  written += j.written ?? 0;
}
console.log(`uploaded ${written}/${items.length}; flagged ${items.filter((x) => x.flagged).length}; used by templates ${items.filter((x) => used.has(x.exercise.id)).length}`);
