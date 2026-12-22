/**
 * Reviewed plan library (D-42): plans designed offline for generic scenarios, each one
 * checked by the same gate as a live answer. A person whose choices match a scenario,
 * and who has at least that scenario's kit, gets the stored plan after it passes the gate
 * again for their own kit and limits; no API call is made.
 */
import type { Experience, Goal, ProgramBody, RestrictionCode, Target } from '@reprhythm/contracts';
import { priorityAreas } from '@reprhythm/planning';
import { LIBRARY } from './library.generated.js';

export interface LibraryScenario {
  goal: Goal;
  /** All goals (the primary one included). */
  goals: Goal[];
  experience: Experience;
  days: number;
  minutes: number;
  /** Kit name from the library script; the entry stores the items themselves. */
  kit: string;
  limits: RestrictionCode[];
  focus: Target[];
  startingPoint: string | null;
}

/** Limits that apply to everyone with the code; pain and free-text limits are checked by the gate instead. */
const GENERAL_LIMITS = new Set<RestrictionCode>(['avoid_heavy_straining', 'high_blood_pressure', 'blood_sugar', 'no_jumping', 'no_floor_work']);

/** The training choices a plan depends on, kit aside (kit is matched as a subset). */
export function librarySignature(s: Pick<LibraryScenario, 'goal' | 'goals' | 'experience' | 'days' | 'minutes' | 'limits' | 'focus' | 'startingPoint'>): string {
  return [
    s.goal,
    [...new Set(s.goals)].sort().join('+'),
    s.experience,
    `d${s.days}`,
    `m${s.minutes}`,
    [...new Set(s.limits.filter((l) => GENERAL_LIMITS.has(l)))].sort().join('+') || 'none',
    // Priority areas as the app counts them (the first three), so Back = lats or upper back.
    [...priorityAreas(s.focus)].sort().join('+') || 'balanced',
    s.startingPoint === 'extra_weight' ? 'low_impact' : 'any_impact',
  ].join('|');
}

export interface LibraryEntry { signature: string; setting: 'gym' | 'home'; kit: readonly string[]; body: ProgramBody }

/** Candidates for these choices whose kit the person has, the fullest kit first. */
export function libraryCandidates(signature: string, setting: 'gym' | 'home', inventory: ReadonlySet<string>): LibraryEntry[] {
  return (LIBRARY as readonly LibraryEntry[])
    .filter((e) => e.signature === signature && e.setting === setting && e.kit.every((k) => inventory.has(k)))
    .sort((a, b) => b.kit.length - a.kit.length);
}
