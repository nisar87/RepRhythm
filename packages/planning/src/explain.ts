/**
 * "Why this plan?" — a short, deterministic account of the choices behind the
 * current program, built from the user's own inputs. No Claude calls.
 */
import type { Experience, Goal, ProgramBody, Restriction, Target } from '@reprhythm/contracts';
import { isEligible, type CatalogView, type PlanningContext } from './eligibility.js';
import { RESTRICTION_RULES } from './policy.js';
import { MAJOR_MUSCLES, PRIORITY_AREAS, areaKey, priorityAreas, weeklyCoverage, type PriorityArea } from './priority.js';
import { chooseTemplate, upperKitThin, composeFromTemplate, personNote, slotSeconds } from './templates.js';
import { cardioDose, restDayWalks, type StartingPointChoice } from './cardio.js';

export interface WhyLine {
  /** Stable id for an icon: schedule, goal, priority, room, coverage, consistency, equipment, restriction, time, cardio. */
  kind: string;
  title: string;
  detail: string;
}

export interface WhyInput {
  program: ProgramBody;
  catalog: CatalogView;
  goals: Goal[];
  primaryGoal: Goal;
  experience: Experience;
  focusAreas: Target[];
  daysPerWeek: number;
  sessionMinutes: number;
  /** The venue the explanation describes (usually the default). */
  venue: 'gym' | 'home';
  gymCtx: PlanningContext | null;
  homeCtx: PlanningContext | null;
  /** Self-described starting point: with a fat-loss goal it sets the cardio dose. */
  startingPoint?: StartingPointChoice;
  ageYears?: number;
  bmi?: number | null;
}

/**
 * One chart row. `sets` are sets aimed at the muscle or area (each set counted
 * once); `helper` is work from lifts aimed elsewhere, counted at half (a press
 * helps the triceps). Areas whose muscles never share a set (Arms: biceps and
 * triceps) list each in `parts`, which add up to `sets`.
 */
export interface WhyCoverage {
  key: string; label: string; sets: number; balanced: number; sessions: number; priority: boolean;
  helper: number; balancedHelper: number;
  /** A priority that got no or little extra work because the sessions are full. */
  timeLimited?: boolean;
  parts?: { key: string; label: string; sets: number; balanced: number }[];
}

export interface WhyPlan {
  lines: WhyLine[];
  /**
   * Priorities the user can put first: those time kept from extra work, when
   * there is more than one priority. The first priority gets the room first.
   */
  firstChoices: { key: string; label: string }[];
  /** Weekly sets for each major muscle and any priority area, this plan vs a balanced week. */
  coverage: WhyCoverage[];
  minutes: { min: number; max: number; cap: number };
}

const SPLIT: Record<string, string> = {
  full_body_2: 'two full-body sessions',
  full_body_3: 'three full-body sessions',
  upper_lower_4: 'an upper/lower split',
  hybrid_5: 'upper, lower, push, pull and legs days',
  hybrid_6: 'upper, lower, push, pull, legs and a second upper day',
  strength_ul_4: 'an upper/lower split around the squat, bench, deadlift and overhead press',
};
const GOAL: Record<Goal, string> = { muscle_gain: 'Build muscle', strength: 'Get stronger', fat_loss: 'Lose fat', maintenance: 'Stay fit' };
const EXPERIENCE: Record<Experience, string> = { beginner: 'new to training', returning: 'coming back', intermediate: '1–3 years in', experienced: '3+ years in' };
const MUSCLE: Partial<Record<Target, string>> = { chest: 'Chest', lats: 'Lats', upper_back: 'Upper back', side_delts: 'Side delts', quads: 'Front thighs', hamstrings: 'Back of thighs', glutes: 'Glutes' };
/** Names for the muscles inside an area (Arms → biceps, triceps). */
const PART: Partial<Record<Target, string>> = {
  biceps: 'Biceps', triceps: 'Triceps', side_delts: 'Side delts', rear_delts: 'Rear delts', front_delts: 'Front delts',
  lats: 'Lats', upper_back: 'Upper back', glutes: 'Glutes', glute_med: 'Side glutes', abs: 'Abs', obliques: 'Obliques',
};
const RESTRICTION_TEXT: Record<string, string> = {
  avoid_heavy_straining: 'Avoid heavy straining',
  high_blood_pressure: 'High blood pressure',
  no_jumping: 'No jumping',
  no_floor_work: 'No lying on the floor',
};

const round = (n: number) => Math.round(n * 10) / 10;
const listOf = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** A breakdown is shown only when each set belongs to one muscle, so the parts add up to the total. */
const sum = (parts: { sets: number }[]) => round(parts.reduce((n, p) => n + p.sets, 0));

export function explainPlan(x: WhyInput): WhyPlan {
  const lines: WhyLine[] = [];
  const ctx = x.venue === 'gym' ? x.gymCtx : x.homeCtx;
  const cov = weeklyCoverage(x.program, x.catalog, x.venue, x.daysPerWeek);
  const base = { daysPerWeek: x.daysPerWeek, experience: x.experience, primaryGoal: x.primaryGoal, goals: x.goals, gymCtx: x.gymCtx, homeCtx: x.homeCtx, catalog: x.catalog, sessionMinutes: x.sessionMinutes, startingPoint: x.startingPoint, ageYears: x.ageYears, bmi: x.bmi };
  const balanced = composeFromTemplate({ ...base, focusAreas: [] });
  const balCov = weeklyCoverage(balanced, x.catalog, x.venue, x.daysPerWeek);

  // Schedule → split
  const template = chooseTemplate(x.daysPerWeek, x.experience, x.primaryGoal, upperKitThin(x.gymCtx ?? x.homeCtx, x.catalog));
  const twice = MAJOR_MUSCLES.filter((m) => (cov[m]?.sessions ?? 0) >= 2).length;
  lines.push({
    kind: 'schedule',
    title: `${x.daysPerWeek} day${x.daysPerWeek === 1 ? '' : 's'} a week → ${SPLIT[template] ?? `${x.program.slots.length} sessions`}`,
    detail: twice === MAJOR_MUSCLES.length ? 'Every major muscle gets trained at least twice a week.' : (() => {
      const none = MAJOR_MUSCLES.filter((m) => (cov[m]?.sessions ?? 0) === 0).length;
      const once = MAJOR_MUSCLES.length - twice - none;
      const parts = [`${twice} of ${MAJOR_MUSCLES.length} major muscles get trained at least twice a week`];
      if (once) parts.push(`${once} once`);
      if (none) parts.push(`${none} only as helpers in other lifts`);
      return `${parts.join('; ')}${once || none ? ', limited by your days, kit or goal' : ''}.`;
    })(),
  });

  // Goal + experience → reps and effort
  const lifts = x.program.slots.flatMap((s) => s.items).filter((i) => i.repsMin !== null && (i.role === 'anchor' || i.role === 'primary'));
  const lo = Math.min(...lifts.map((i) => i.repsMin!));
  const hi = Math.max(...lifts.map((i) => i.repsMax!));
  const rirs = lifts.map((i) => i.rirTarget).filter((r): r is number => r !== null);
  const rir = rirs.length ? Math.min(...rirs) : 2;
  lines.push({
    kind: 'goal',
    title: `${GOAL[x.primaryGoal]}, ${EXPERIENCE[x.experience]}`,
    detail: `Main lifts use ${lo}–${hi} reps, stopping about ${rir} rep${rir === 1 ? '' : 's'} before failure.${cardioSentence(x)}${personNote(x.ageYears, x.bmi) ? ` ${personNote(x.ageYears, x.bmi)}` : ''}`,
  });

  // Priority areas: the same ones the plan builder used (at most three).
  const areas = priorityAreas(x.focusAreas);
  const keys: { key: string; label: string; targets: Target[]; priority: boolean }[] = [
    ...areas.map((a) => ({ key: a, label: PRIORITY_AREAS[a].label, targets: PRIORITY_AREAS[a].targets, priority: true })),
    ...MAJOR_MUSCLES.filter((m) => !areas.some((a) => PRIORITY_AREAS[a].targets.includes(m))).map((m) => ({ key: m, label: MUSCLE[m]!, targets: [m], priority: false })),
  ];
  // One set of rows feeds both the chart and the sentences, so they cannot disagree.
  const coverage: WhyCoverage[] = keys.map((k) => {
    const ck = k.priority ? areaKey(k.key as PriorityArea) : k.key;
    const parts = k.priority && k.targets.length > 1
      ? k.targets.map((t) => ({ key: t, label: PART[t] ?? t, sets: round(cov[t]?.direct ?? 0), balanced: round(balCov[t]?.direct ?? 0) })).filter((r) => r.sets > 0 || r.balanced > 0)
      : undefined;
    return {
      key: k.key, label: k.label, priority: k.priority, sets: round(cov[ck]?.direct ?? 0), balanced: round(balCov[ck]?.direct ?? 0), sessions: cov[ck]?.sessions ?? 0,
      helper: round(cov[ck]?.indirect ?? 0), balancedHelper: round(balCov[ck]?.indirect ?? 0), ...(parts && parts.length > 1 && sum(parts) === round(cov[ck]?.direct ?? 0) ? { parts } : {}),
    };
  });
  const vs = (c: (typeof coverage)[number]) => `${c.label.toLowerCase()} ${c.sets} vs ${c.balanced}`;
  // Spare time in the roomiest session; under ~6 min there is no room for another exercise.
  const spare = Math.max(...x.program.slots.map((s) => x.sessionMinutes * 60 - slotSeconds(s, x.catalog))) / 60;
  const venueCtx = x.venue === 'gym' ? x.gymCtx : x.homeCtx;
  const kitHasExtra = (a: PriorityArea) => !!venueCtx && PRIORITY_AREAS[a].addons.some((add) => (x.venue === 'gym' ? add.gym : add.home).some((id) => {
    const e = x.catalog.get(id);
    return !!e && isEligible(e, venueCtx);
  }));
  for (const c of coverage.filter((r) => r.priority)) {
    const pct = c.balanced > 0 ? Math.round((c.sets / c.balanced - 1) * 100) : 0;
    const split = c.parts ? ` ${c.parts.map((p, i) => `${i === 0 ? p.label : p.label.toLowerCase()} ${p.sets}`).join(', ')}.` : '';
    const helper = c.helper >= 1 ? ` +${Math.round(c.helper)} estimated indirect sets.` : '';
    const short = pct < 30 && spare < 6 ? ' Your session time leaves no room for more.' : '';
    if (short || (c.sets <= c.balanced && (c.sets < c.balanced || kitHasExtra(c.key as PriorityArea)))) c.timeLimited = true;
    lines.push({
      kind: 'priority',
      title: `Priority: ${c.label}`,
      detail: c.sets > c.balanced
        ? `${c.sets} sets a week instead of ${c.balanced} (+${pct}%), spread over ${c.sessions} sessions.${split}${helper}${short}`
        : c.sets < c.balanced || kitHasExtra(c.key as PriorityArea)
          ? `${c.sets} sets a week, the same as a balanced week: your session time leaves no room for more.${split}`
          : `Your kit has no extra ${c.label.toLowerCase()} exercises here, so the dose stays at ${c.sets} sets a week.`,
    });
  }
  const limited = coverage.filter((r) => r.timeLimited);
  // Putting one priority first only helps when some priority got extra work:
  // if none did, the sessions are full and order changes nothing.
  const someRoom = coverage.some((r) => r.priority && r.sets > r.balanced);
  const reorder = areas.length > 1 && someRoom;
  const firstChoices = reorder ? limited.map((r) => ({ key: r.key, label: r.label })) : [];
  if (limited.length) {
    const names = listOf(limited.map((r) => r.label));
    lines.push({
      kind: 'room',
      title: `No time for more ${names}`,
      detail: reorder
        ? `Your ${x.sessionMinutes}-min sessions are full, so ${names} ${limited.length === 1 ? 'stays' : 'stay'} near a balanced week. Put one priority first and it gets the room first.`
        : `Your ${x.sessionMinutes}-min sessions are full, so ${names} ${limited.length === 1 ? 'stays' : 'stay'} near a balanced week. Longer sessions leave room for more.`,
    });
  }
  if (areas.length) {
    const others = coverage.filter((r) => !r.priority);
    const down = others.filter((r) => r.sets < r.balanced);
    const up = others.filter((r) => r.sets > r.balanced);
    const parts: string[] = [];
    if (down.length) parts.push(`To make room for your priorities, ${down.map(vs).join(', ')} get${down.length === 1 ? 's' : ''} a set less here and there; ${down.length === 1 ? 'it is' : 'they are'} still trained, enough to keep ${down.length === 1 ? 'it' : 'them'}.`);
    if (up.length) parts.push(`${up.map(vs).join(', ')} also get${up.length === 1 ? 's' : ''} more, from the extra priority exercises.`);
    lines.push({
      kind: 'coverage',
      title: 'The rest of your body stays covered',
      detail: parts.length ? cap(parts.join(' ')) : 'Every other major muscle keeps its usual weekly sets.',
    });
  } else {
    lines.push({ kind: 'coverage', title: 'Balanced', detail: 'No area is prioritised; work is spread evenly across your body.' });
  }

  // Consistency: anchors that repeat for measuring progress
  const anchors = [...new Set(x.program.slots.flatMap((s) => s.items).filter((i) => i.role === 'anchor').map((i) => (x.venue === 'gym' ? i.gymExerciseId : i.homeExerciseId) ?? i.gymExerciseId ?? i.homeExerciseId))]
    .map((id) => (id ? x.catalog.get(id)?.name : undefined))
    .filter((n): n is string => !!n);
  if (anchors.length) {
    lines.push({ kind: 'consistency', title: 'Same main lifts each week', detail: `${anchors.length > 3 ? `${anchors.slice(0, 3).join(', ')} and ${anchors.length - 3} more` : listOf(anchors)} ${anchors.length === 1 ? 'repeats' : 'repeat'} so your progress shows. Smaller exercises change each block for a new angle.` });
  }

  // Restrictions: what they changed, compared with the same plan without them
  const active = (ctx?.restrictions ?? []).filter((r: Restriction) => r.status === 'active' && RESTRICTION_RULES[r.code].blocks.length > 0);
  if (active.length) {
    const free = (c: PlanningContext | null) => (c ? { ...c, restrictions: [] } : null);
    const unrestricted = composeFromTemplate({ ...base, focusAreas: x.focusAreas, gymCtx: free(x.gymCtx), homeCtx: free(x.homeCtx) });
    const ids = (p: ProgramBody) => new Set(p.slots.flatMap((s) => s.items.map((i) => (x.venue === 'gym' ? i.gymExerciseId : i.homeExerciseId))).filter((v): v is string => !!v));
    const kept = ids(x.program);
    const out = [...ids(unrestricted)].filter((id) => !kept.has(id) && active.some((r) => RESTRICTION_RULES[r.code].blocks.some((t) => x.catalog.get(id)?.demandTags.includes(t))));
    for (const r of active) {
      const mine = out.filter((id) => RESTRICTION_RULES[r.code].blocks.some((t) => x.catalog.get(id)?.demandTags.includes(t))).map((id) => x.catalog.get(id)!.name);
      const extra = RESTRICTION_RULES[r.code].minRir ? ` Sets stop at least ${RESTRICTION_RULES[r.code].minRir} reps short of failure.` : '';
      // Main lifts the limit replaced, slot by slot, so the real coverage limit is visible.
      const anchorOf = (p: ProgramBody, si: number) => {
        const it = p.slots[si]?.items.find((i) => i.role === 'anchor');
        return it ? (x.venue === 'gym' ? it.gymExerciseId : it.homeExerciseId) ?? null : null;
      };
      const swaps = new Map<string, string>();
      x.program.slots.forEach((_, si) => {
        const was = anchorOf(unrestricted, si);
        const now = anchorOf(x.program, si);
        // Only a like-for-like change is a replacement (a squat does not replace a push-up).
        if (was && now && was !== now && mine.includes(x.catalog.get(was)!.name) && x.catalog.get(was)!.patterns.some((pt) => x.catalog.get(now)!.patterns.includes(pt))) swaps.set(x.catalog.get(was)!.name, x.catalog.get(now)!.name);
      });
      const mainSwap = swaps.size ? ` ${[...swaps].map(([was, now]) => `${now} replaces ${was}`).join('; ')}.` : '';
      lines.push({
        kind: 'restriction',
        title: RESTRICTION_TEXT[r.code] ?? r.code,
        detail: (mine.length ? `Leaves out ${mine.slice(0, 3).join(', ')}${mine.length > 3 ? ` and ${mine.length - 3} more` : ''}; similar safer exercises take their place.${mainSwap}` : 'None of your exercises needed changing.') + extra,
      });
    }
  }

  // Equipment
  if (ctx) {
    const inv = ctx.inventory;
    const kit = x.venue === 'gym'
      ? (inv.has('barbell') && inv.has('cable_station') && inv.has('leg_press') ? 'Standard gym' : 'Limited gym equipment')
      : [inv.has('mini_loop_band') && 'mini bands', (inv.has('long_loop_band') || inv.has('tube_band_handles')) && 'long bands', inv.has('dumbbell') && 'dumbbells'].filter(Boolean).join(', ') || 'bodyweight only';
    // Arms count too: a kit with no curl leaves biceps with only the help pulls give.
    const gaps = [...MAJOR_MUSCLES, 'biceps', 'triceps'].filter((m) => (cov[m]?.direct ?? 0) === 0) as Target[];
    // Only blame the kit when nothing it can do aims at the muscle; otherwise the plan left it
    // out on purpose (no arm or lateral-raise isolation for fat loss, fitness or strength).
    const kitCan = (m: Target) => x.catalog.all().some((e) => e.review.status === 'approved' && e.primaryTargets.includes(m) && isEligible(e, ctx));
    const missing = gaps.filter((m) => !kitCan(m));
    const leftOut = gaps.filter((m) => kitCan(m));
    const named = (ms: Target[]) => listOf(ms.map((m) => (MUSCLE[m] ?? PART[m]!).toLowerCase()));
    const needsAnchor = missing.some((m) => m === 'lats' || m === 'side_delts' || m === 'upper_back');
    const hasDb = inv.has('dumbbell');
    const tip = x.venue !== 'home' || missing.length === 0 ? ''
      : needsAnchor
        ? hasDb ? ' A flat bench to support a one-arm row, or long bands with a door anchor, would cover them.' : ' Long bands with a door anchor, or dumbbells, would cover them.'
        : hasDb ? ' A long band would cover them.' : ' A long band or dumbbells would cover them.';
    lines.push({
      kind: 'equipment',
      title: x.venue === 'gym' ? `Gym: ${kit}` : `Home: ${kit}`,
      detail: (missing.length
        ? `Every exercise matches what you have. This kit can’t load ${named(missing)}, so they get no direct work here.${tip}`
        : 'Every exercise matches what you said you have there.')
        + (leftOut.length ? ` For your goal, ${named(leftOut)} get no separate isolation exercise; presses, pulls and leg work train them.` : ''),
    });
  }

  // Time
  const secs = x.program.slots.map((s) => slotSeconds(s, x.catalog));
  const min = Math.round(Math.min(...secs) / 60);
  const max = Math.round(Math.max(...secs) / 60);
  lines.push({
    kind: 'time',
    title: max - x.sessionMinutes >= 3 ? `About ${max} min (you chose ${x.sessionMinutes})` : `Fits ${x.sessionMinutes} min`,
    detail: `Sessions run about ${min === max ? `${min}` : `${min}–${max}`} min, counting warm-up, setup, rests and moving between exercises.`,
  });

  return { lines, firstChoices, coverage, minutes: { min, max, cap: x.sessionMinutes } };
}



/** The cardio part of the goal line, from the saved plan's own cardio minutes (D-35). */
function cardioSentence(x: WhyInput): string {
  const dose = cardioDose(x.goals, x.startingPoint);
  if (!dose) return '';
  const per = x.program.slots.map((s) => Math.round(s.items.filter((i) => i.role === 'conditioning').reduce((n, i) => n + (i.durationSeconds ?? 0) * i.sets, 0) / 60));
  const weekly = per.reduce((a, b) => a + b, 0);
  const withCardio = per.filter((m) => m > 0);
  const lo = Math.min(...withCardio);
  const hi = Math.max(...withCardio);
  const amount = lo === hi ? `${lo} min` : `${lo}–${hi} min`;
  let text = !withCardio.length
    ? ' Your session time is full with lifting, so cardio moves to rest days.'
    : withCardio.length === per.length
      ? ` Each session ends with ${amount} of steady${dose.lowImpactOnly ? ', low-impact' : ''} cardio.`
      : ` ${withCardio.length} of ${per.length} sessions end with ${amount} of steady${dose.lowImpactOnly ? ', low-impact' : ''} cardio.`;
  const walks = restDayWalks(dose, weekly, x.daysPerWeek);
  if (walks) text += ` Add a brisk ${walks.minutes}-min walk on ${walks.count === 1 ? 'one rest day' : `${walks.count} rest days`} to reach about ${dose.weeklyTargetMinutes} min a week.`;
  return text;
}
