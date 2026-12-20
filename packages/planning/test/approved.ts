import type { Exercise } from '@reprhythm/contracts';

/**
 * The starter catalog in the repo is unreviewed (draft/checked). Tests that
 * exercise planning behaviour stand in for the owner's approval here; the
 * eligibility tests use the records as they really are.
 */
export const asApproved = (e: Exercise): Exercise => ({ ...e, review: { ...e.review, status: 'approved' } });

