import { readFileSync } from 'node:fs';
import type { Exercise } from '@reprhythm/contracts';

/**
 * The starter catalog in the repo is unreviewed (draft/checked). Tests that
 * exercise planning behaviour stand in for the owner's approval here; the
 * eligibility tests use the records as they really are.
 */
// Approval on staging also marks the demand tags reviewed (every released record has both).
export const asApproved = (e: Exercise): Exercise => ({ ...e, demandTagsReviewed: true, review: { ...e.review, status: 'approved' } });


/** Ids approved on staging: every reviewed batch, in order. */
export const REVIEW_BATCHES = ['starter-batch-1.mjs', 'starter-batch-2.mjs', 'starter-batch-3.mjs', 'starter-batch-4.mjs', 'starter-batch-5.mjs', 'starter-batch-6.mjs', 'starter-batch-7.mjs', 'starter-batch-8.mjs', 'starter-batch-9.mjs', 'starter-batch-10.mjs', 'starter-batch-11.mjs', 'starter-batch-12.mjs', 'starter-batch-13.mjs', 'starter-batch-14.mjs'];
export function approvedIds(batches: string[] = REVIEW_BATCHES): Set<string> {
  const ids = batches.flatMap((f) => {
    const src = readFileSync(new URL(`../../../content/catalog/reviews/${f}`, import.meta.url), 'utf8');
    return ['BATCH', 'REVISED'].flatMap((k) => {
      const part = src.split(`export const ${k} = [`)[1];
      return part ? [...part.split('];')[0]!.matchAll(/['"]([a-z0-9_]+)['"]/g)].map((m) => m[1]!) : [];
    });
  });
  return new Set(ids);
}
