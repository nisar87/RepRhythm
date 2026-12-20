/**
 * Restriction policy. Maps a restriction code to demand tags it blocks.
 *
 * STATUS: pilot draft, pending appropriate review. It is a conservative
 * *filter* only — it does not prescribe medical or exertion thresholds
 * (no rep/RPE/blood-pressure numbers). Those stay pending review (D-06).
 */
import type { DemandTag, RestrictionCode } from '@reprhythm/contracts';

export const POLICY_VERSION = 'policy-pilot-draft-1';

export interface RestrictionRule {
  blocks: DemandTag[];
  /** When true, exercises whose demand tags are not yet reviewed are ineligible. */
  requiresReviewedTags: boolean;
  /** One-line, non-medical note shown in the workout. */
  cue?: string;
  /** Fewest reps to keep in reserve; breath-holding strain climbs near failure. */
  minRir?: number;
  /** Shown once per workout (not per exercise), for limits that don't remove exercises. */
  sessionNote?: string;
}

// Tag-based limits only trust tags a reviewer has checked (every approved record
// has them; the release check enforces it). Draft records with unchecked tags are
// never chosen for someone with these limits.
export const RESTRICTION_RULES: Record<RestrictionCode, RestrictionRule> = {
  avoid_heavy_straining: {
    blocks: ['heavy_bracing', 'breath_hold_risk'],
    requiresReviewedTags: true,
    cue: 'Keep breathing through each rep — no breath-holding.',
    minRir: 2,
  },
  high_blood_pressure: {
    blocks: ['heavy_bracing', 'breath_hold_risk', 'head_below_heart'],
    requiresReviewedTags: true,
    cue: 'Keep breathing through each rep — no breath-holding.',
    minRir: 2,
  },
  no_jumping: { blocks: ['jumping', 'high_impact'], requiresReviewedTags: true },
  no_floor_work: { blocks: ['floor_transition', 'lying_supine', 'lying_prone', 'kneeling'], requiresReviewedTags: true },
  // Pain/injury and other free-form restrictions act through specific
  // exercise/similarity-group blocks rather than generic tags.
  pain_injury: { blocks: [], requiresReviewedTags: false },
  // Exercise is recommended with diabetes; the practical precaution is low blood sugar
  // during or after a session (ADA / ACSM joint guidance), not exercise choice.
  blood_sugar: { blocks: [], requiresReviewedTags: false, sessionNote: 'Have a quick sugar source with you, and stop if you feel shaky, sweaty or dizzy.' },
  // Free text the app can't interpret: it says so, and points to swap and the person's own advice.
  other: { blocks: [], requiresReviewedTags: false, sessionNote: 'Your other limit isn’t checked automatically: follow your doctor’s or physio’s advice and swap anything that doesn’t suit it.' },
};
