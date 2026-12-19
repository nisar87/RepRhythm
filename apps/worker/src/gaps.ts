import { gapRecords, type BuiltWorkout } from '@reprhythm/planning';
import type { Setting } from '@reprhythm/contracts';
import type { Env } from './env.js';
import { catalogRevision } from './catalog.js';
import type { UserState } from './state.js';
import { nowIso } from './util.js';

/**
 * Upsert the generalized gaps of one built workout (spec §5 step 2–3).
 * Only coarse scenario fields are stored; see packages/planning/src/gaps.ts.
 * A resolved gap reopens only once the catalog has changed since it was
 * resolved; a snoozed one after 30 days; a rejected one stays closed.
 */
export async function recordGaps(env: Env, state: UserState, built: BuiltWorkout, setting: Setting, minutes: number): Promise<number> {
  if (!built.gaps.length || !state.profile) return 0;
  const revision = Number(await catalogRevision(env.DB));
  const recs = gapRecords(built.gaps, {
    catalogRevision: revision,
    setting,
    equipment: state.equipment[setting]?.items ?? [],
    minutes,
    experience: state.profile.experience,
  });
  if (!recs.length) return 0;
  const now = nowIso();
  const snoozeEnd = new Date(Date.now() - 30 * 86400_000).toISOString();
  await env.DB.batch(
    recs.map((r) =>
      env.DB.prepare(
        `INSERT INTO catalog_gaps (gap_key, data, count, state, first_seen, last_seen, catalog_revision, state_revision, state_changed_at)
         VALUES (?1, ?2, 1, 'open', ?3, ?3, ?4, ?4, ?3)
         ON CONFLICT(gap_key) DO UPDATE SET
           count = count + 1, last_seen = ?3, data = ?2, catalog_revision = ?4,
           state = CASE
             WHEN state = 'resolved' AND ?4 > state_revision THEN 'open'
             WHEN state = 'snoozed' AND state_changed_at < ?5 THEN 'open'
             ELSE state END,
           state_changed_at = CASE
             WHEN (state = 'resolved' AND ?4 > state_revision) OR (state = 'snoozed' AND state_changed_at < ?5) THEN ?3
             ELSE state_changed_at END`,
      ).bind(r.key, JSON.stringify(r.data), now, revision, snoozeEnd),
    ),
  );
  return recs.length;
}
