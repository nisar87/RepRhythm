import type { Exercise } from '@reprhythm/contracts';

/**
 * The starter catalog in the repo is unreviewed (draft/checked). Tests that
 * exercise planning behaviour stand in for the owner's approval here; the
 * eligibility tests use the records as they really are.
 */
export const asApproved = (e: Exercise): Exercise => ({ ...e, review: { ...e.review, status: 'approved' } });

/**
 * Keep the existing constrained home-priority regression on its reviewed
 * exercise pool. With either new curl promoted, the balanced comparator
 * gains hamstring work and measures a different planning scenario.
 */
const newMiniBandCurls = new Set(['mini_band_prone_leg_curl', 'mini_band_standing_leg_curl']);

export const asPriorityBaseline = (e: Exercise): Exercise =>
  newMiniBandCurls.has(e.id) ? e : asApproved(e);
