/**
 * Catalog access. Records are validated when written (import/review), so
 * reads only JSON.parse. Parsed catalog is cached per isolate and refreshed
 * when catalog_meta.revision changes (one tiny query per request).
 */
import type { Exercise } from '@reprhythm/contracts';
import { catalogView, type CatalogView } from '@reprhythm/planning';
import type { Env } from './env.js';

interface Cached {
  revision: string;
  view: CatalogView;
}
let cache: Cached | null = null;

export async function catalogRevision(db: D1Database): Promise<string> {
  const row = await db.prepare("SELECT value FROM catalog_meta WHERE key = 'revision'").first<{ value: string }>();
  return row?.value ?? '0';
}

/** The revision is re-read at most every 30 s per isolate: reviews change it rarely, and each check is a round trip. */
let checked = { at: 0, revision: '' };
const REVISION_TTL_MS = 30_000;

export function _resetCatalogRevisionCheck(): void {
  checked = { at: 0, revision: '' };
}

export async function getCatalog(env: Env): Promise<{ view: CatalogView; release: string }> {
  let revision = checked.revision;
  if (!revision || Date.now() - checked.at > REVISION_TTL_MS || env.ENVIRONMENT === 'test') {
    revision = await catalogRevision(env.DB);
    checked = { at: Date.now(), revision };
  }
  if (!cache || cache.revision !== revision) {
    const rows = await env.DB.prepare("SELECT data FROM catalog_exercises WHERE status NOT IN ('rejected','retired','imported')").all<{ data: string }>();
    const exercises = rows.results.map((r) => JSON.parse(r.data) as Exercise);
    cache = { revision, view: catalogView(exercises) };
  }
  return { view: cache.view, release: `cat-r${revision}` };
}

/** Any catalog records by id, retired ones included: for history that must not change when an exercise is retired. */
export async function exercisesByIdAnyStatus(env: Env, ids: readonly string[]): Promise<Map<string, Exercise>> {
  const out = new Map<string, Exercise>();
  for (let i = 0; i < ids.length; i += 50) {
    const part = ids.slice(i, i + 50);
    const rows = await env.DB.prepare(`SELECT data FROM catalog_exercises WHERE id IN (${part.map(() => '?').join(',')})`).bind(...part).all<{ data: string }>();
    for (const r of rows.results) { const e = JSON.parse(r.data) as Exercise; out.set(e.id, e); }
  }
  return out;
}

export async function bumpCatalogRevision(db: D1Database): Promise<D1PreparedStatement> {
  // This isolate sees its own change at once; others within the revision TTL.
  _resetCatalogRevisionCheck();
  return db.prepare("UPDATE catalog_meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'revision'");
}

export function _resetCatalogCacheForTests() {
  cache = null;
  _resetCatalogRevisionCheck();
}
