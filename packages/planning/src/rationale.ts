/**
 * "Designed for you" lines for a Claude-designed plan. Claude explains *why*;
 * every number the user sees (weekly sets, training days, the starter week it
 * is compared with) is computed here from the saved, validated plan, so the
 * explanation cannot disagree with it. Number claims in Claude's text are
 * removed rather than trusted.
 */
import type { PoseSet, ProgramBody, Target } from '@reprhythm/contracts';
import { TARGETS } from '@reprhythm/contracts';
import { mainTargetsOf } from './builder.js';
import type { CatalogView } from './eligibility.js';
import { weeklyCoverage } from './priority.js';

export interface RationaleItem {
  change: string;
  why: string;
  evidence: string[];
  targets?: Target[];
  exerciseIds?: string[];
}

export interface RationaleFact {
  key: Target;
  label: string;
  sets: number;
  sessions: number;
  starterSets: number;
  starterSessions: number;
}

export interface RationaleView {
  change: string;
  why: string;
  evidence: string[];
  facts: RationaleFact[];
  exercises: { id: string; name: string; pose: PoseSet | null; mainTargets: Target[] }[];
}

const LABEL: Record<string, string> = {
  glutes: 'Glutes', glute_med: 'Side glutes', quads: 'Front thighs', hamstrings: 'Back of thighs', adductors: 'Adductors', calves: 'Calves',
  chest: 'Chest', upper_back: 'Upper back', lats: 'Lats', front_delts: 'Front delts', side_delts: 'Side delts', rear_delts: 'Rear delts',
  biceps: 'Biceps', triceps: 'Triceps', forearms: 'Forearms', abs: 'Abs', obliques: 'Obliques', lower_back: 'Lower back', traps: 'Traps',
};
/** Words in Claude's text that name a muscle, for older entries that did not list targets. */
const WORDS: [RegExp, Target[]][] = [
  [/\bbiceps?\b|\bcurls?\b/i, ['biceps']],
  [/\btriceps?\b/i, ['triceps']],
  [/\bside delts?\b|\blateral raises?\b/i, ['side_delts']],
  [/\brear delts?\b/i, ['rear_delts']],
  [/\bfront delts?\b/i, ['front_delts']],
  [/\bchest\b|\bpecs?\b/i, ['chest']],
  [/\blats?\b/i, ['lats']],
  [/\bupper back\b/i, ['upper_back']],
  [/\bglutes?\b/i, ['glutes']],
  [/\bhamstrings?\b/i, ['hamstrings']],
  [/\bquads?\b/i, ['quads']],
  [/\bcalves\b|\bcalf\b/i, ['calves']],
];

const NUMBER_WORD = '(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)';
const COUNTED = '(?:sets?|sessions?|days?|times?|reps?|weeks?|exercises?|workouts?|minutes?|min)';
/** A sentence makes a number claim if it has a digit, or a number word next to something counted, or "twice/thrice". */
const NUMERIC = new RegExp(`\\d|\\b${NUMBER_WORD}\\b(?:\\s+\\w+){0,2}\\s+${COUNTED}\\b|\\b(?:twice|thrice)\\b`, 'i');

/** Drop the sentences of `text` that state a number; the app shows numbers from the plan instead. */
export function stripNumericClaims(text: string): string {
  const sentences = text.match(/[^.!?]+[.!?]*/g) ?? [];
  return sentences.filter((s) => !NUMERIC.test(s)).map((s) => s.trim()).filter(Boolean).join(' ').trim();
}

const VALID = new Set<string>(TARGETS);
const listOf = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** Clean one stored entry: keep only known targets, ids in the plan, and text without number claims. */
export function cleanRationale(items: readonly RationaleItem[], program: ProgramBody): RationaleItem[] {
  const ids = new Set(program.slots.flatMap((s) => s.items.flatMap((i) => [i.gymExerciseId, i.homeExerciseId])).filter((x): x is string => !!x));
  return items.map((r) => ({
    change: stripNumericClaims(r.change),
    why: stripNumericClaims(r.why),
    evidence: r.evidence,
    targets: [...new Set((r.targets ?? []).filter((t) => VALID.has(t)))].slice(0, 3),
    exerciseIds: [...new Set((r.exerciseIds ?? []).filter((id) => ids.has(id)))].slice(0, 3),
  }));
}

/**
 * The entries as shown: text without number claims, plus facts and pictures
 * taken from the saved plan. `starter` is the reviewed template week for the
 * same inputs, so "starter 6 · 3 days" is the comparison Claude was asked about.
 */
export function rationaleView(items: readonly RationaleItem[], program: ProgramBody, starter: ProgramBody | null, catalog: CatalogView, venue: 'gym' | 'home', perWeek?: number): RationaleView[] {
  const cov = weeklyCoverage(program, catalog, venue, perWeek);
  const base = starter ? weeklyCoverage(starter, catalog, venue, perWeek) : null;
  const round = (n: number) => Math.round(n * 10) / 10;
  return cleanRationale(items, program)
    .map((r, i) => {
      const raw = items[i]!;
      const targets = r.targets!.length ? r.targets! : [...new Set(WORDS.filter(([re]) => re.test(`${raw.change} ${raw.why}`)).flatMap(([, t]) => t))].slice(0, 3);
      const facts = targets.map((t) => ({
        key: t,
        label: LABEL[t] ?? t,
        sets: round(cov[t]?.direct ?? 0),
        sessions: cov[t]?.sessions ?? 0,
        starterSets: round(base?.[t]?.direct ?? 0),
        starterSessions: base?.[t]?.sessions ?? 0,
      }));
      const exercises = r.exerciseIds!.map((id) => catalog.get(id)).filter((e) => !!e).map((e) => ({ id: e!.id, name: e!.name, pose: e!.media.pose ?? null, mainTargets: mainTargetsOf(e!) }));
      // A headline that was only a number claim: lead with the first reason sentence,
      // or else say which way the plan's own numbers moved.
      let change = r.change;
      let why = r.why;
      if (!change && why) {
        const [first, ...rest] = why.match(/[^.!?]+[.!?]*/g) ?? [why];
        change = first!.trim().replace(/[.!]$/, '');
        why = rest.join(' ').trim();
      }
      if (!change && facts.length) {
        const labels = listOf(facts.map((f) => f.label));
        const up = facts.every((f) => f.sets >= f.starterSets) && facts.some((f) => f.sets > f.starterSets);
        const down = facts.every((f) => f.sets <= f.starterSets) && facts.some((f) => f.sets < f.starterSets);
        change = up ? `More ${labels} work` : down ? `Less ${labels} work` : `${labels} reshaped`;
      }
      if (!change) change = exercises.map((e) => e.name).join(', ');
      return { change, why, evidence: r.evidence, facts, exercises };
    })
    .filter((r) => r.change);
}
