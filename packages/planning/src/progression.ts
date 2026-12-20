/**
 * Progression from RECORDED evidence only (AI-02, v0.2 §6 rule 4).
 * One-tap completions carry no sets, so they never move a suggestion.
 * Increments are one step at most; exact bounds are pending review.
 */
import type { Exercise, ProgramItem, SetLog } from '@reprhythm/contracts';
import { daysBetween } from './dates.js';

export interface ExerciseHistoryEntry {
  workoutId: string;
  localDate: string;
  effortFeedback: 'easy' | 'about_right' | 'too_hard' | null;
  sets: SetLog[];
}

export interface Suggestion {
  loadKg: number | null;
  bandLevel: string | null;
  notes: string[];
}

function fmtKg(n: number): string {
  return Number.isInteger(n) ? `${n} kg` : `${n.toFixed(1).replace(/\.0$/, '')} kg`;
}

/**
 * @param history newest first, only sessions where this exact exercise had ≥1 logged set.
 * @param bandLevels user's band labels lightest → heaviest for the band type.
 */
export function suggestNext(
  exercise: Exercise,
  item: Pick<ProgramItem, 'repsMin' | 'repsMax' | 'durationSeconds' | 'progressionRuleId' | 'sets'>,
  history: readonly ExerciseHistoryEntry[],
  bandLevels: readonly string[] = [],
  /** Today's local date; enables the return-from-break rule (D-25). */
  today?: string,
): Suggestion {
  const last = history.find((h) => h.sets.length > 0);
  const s = suggestProgression(exercise, item, last, bandLevels);
  if (!last || !today) return s;
  return afterBreak(s, exercise, last, today);
}

/**
 * Return from a break (PLN-09, D-25). Strength holds for about three weeks without
 * training and declines after that (Bosquet et al. 2013 detraining meta-analysis), so:
 * 21–55 days away → no increase on the first session back; 56+ days → about 10% lighter.
 */
export const BREAK_HOLD_DAYS = 21;
export const BREAK_LIGHTER_DAYS = 56;
function afterBreak(s: Suggestion, exercise: Exercise, last: ExerciseHistoryEntry, today: string): Suggestion {
  const away = daysBetween(last.localDate, today);
  if (away < BREAK_HOLD_DAYS) return s;
  const weeks = Math.floor(away / 7);
  const loads = last.sets.map((x) => x.loadKg).filter((n): n is number => n !== null);
  const lastLoad = loads.length ? Math.max(...loads) : null;
  const lastBand = last.sets.map((x) => x.bandLevel).find((b): b is string => !!b) ?? null;
  const summary = s.notes[0] ?? '';
  if (away >= BREAK_LIGHTER_DAYS && lastLoad !== null) {
    const step = exercise.load.increment > 0 ? exercise.load.increment : 0.5;
    const lighter = Math.max(step, Math.round((lastLoad * 0.9) / step) * step);
    return { loadKg: Math.round(lighter * 100) / 100, bandLevel: null, notes: [summary, `Back after ${weeks} weeks: start about 10% lighter (${fmtKg(lighter)}) and build up again.`] };
  }
  if (away >= BREAK_LIGHTER_DAYS && lastBand) {
    return { loadKg: null, bandLevel: lastBand, notes: [summary, `Back after ${weeks} weeks: same band, stop 2–3 reps short this time.`] };
  }
  // 3–8 weeks: hold, never increase on the first session back.
  return { loadKg: lastLoad ?? s.loadKg, bandLevel: lastBand ?? s.bandLevel, notes: [summary, `First session in ${weeks} weeks: same as last time; increase next time if it feels easy.`] };
}

function suggestProgression(
  exercise: Exercise,
  item: Pick<ProgramItem, 'repsMin' | 'repsMax' | 'durationSeconds' | 'progressionRuleId' | 'sets'>,
  last: ExerciseHistoryEntry | undefined,
  bandLevels: readonly string[],
): Suggestion {
  if (!last) {
    const notes: string[] = [];
    if (exercise.load.type === 'external_kg' || exercise.load.type === 'machine_kg') {
      notes.push('First time: pick a weight you could lift for about 2 more reps.');
    } else if (exercise.load.type === 'band_level') {
      notes.push('First time: choose a band that leaves about 2 reps in reserve.');
    }
    return { loadKg: null, bandLevel: null, notes };
  }

  const working = last.sets;
  const loads = working.map((s) => s.loadKg).filter((n): n is number => n !== null);
  const lastLoad = loads.length ? Math.max(...loads) : null;
  const lastBand = working.map((s) => s.bandLevel).find((b): b is string => !!b) ?? null;
  const repsAll = working.map((s) => s.reps ?? 0);
  const hitTop =
    item.repsMax !== null &&
    working.length >= Math.min(item.sets, 2) &&
    repsAll.every((r) => r >= (item.repsMax ?? Infinity));
  const tooHard = last.effortFeedback === 'too_hard';
  const summary = `Last time: ${working.length}×${repsAll.join('/')}${lastLoad !== null ? ` @ ${fmtKg(lastLoad)}` : lastBand ? ` (${lastBand})` : ''}.`;

  switch (item.progressionRuleId) {
    case 'reps_then_load_v1': {
      if (lastLoad === null) return { loadKg: null, bandLevel: lastBand, notes: [summary] };
      if (hitTop && !tooHard) {
        const next = Math.round((lastLoad + exercise.load.increment) * 100) / 100;
        return { loadKg: next, bandLevel: null, notes: [summary, `You hit the top of the range — try ${fmtKg(next)}.`] };
      }
      return {
        loadKg: lastLoad,
        bandLevel: null,
        notes: [summary, tooHard ? 'It felt too hard last time — keep the same weight.' : 'Same weight; aim for one more rep where you can.'],
      };
    }
    case 'band_progression_v1': {
      if (!lastBand) return { loadKg: null, bandLevel: null, notes: [summary] };
      const idx = bandLevels.indexOf(lastBand);
      if (hitTop && !tooHard && idx >= 0 && idx < bandLevels.length - 1) {
        const next = bandLevels[idx + 1]!;
        return { loadKg: null, bandLevel: next, notes: [summary, `Top of the range — try the ${next} band.`] };
      }
      if (hitTop && !tooHard && (idx === bandLevels.length - 1 || idx < 0)) {
        return { loadKg: null, bandLevel: lastBand, notes: [summary, 'Top of the range — slow the lowering to 3 seconds.'] };
      }
      return { loadKg: null, bandLevel: lastBand, notes: [summary, 'Same band; aim for one more rep.'] };
    }
    case 'timed_progression_v1':
    case 'hold_v1':
    default:
      return { loadKg: lastLoad, bandLevel: lastBand, notes: [summary] };
  }
}
