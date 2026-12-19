/**
 * "Why this plan?" — a short, deterministic account of the choices behind the
 * current program, built from the user's own inputs. No Claude calls.
 */
import type { Experience, Goal, ProgramBody, Restriction, Target } from '@reprhythm/contracts';
import type { CatalogView, PlanningContext } from './eligibility.js';
import { RESTRICTION_RULES } from './policy.js';
import { MAJOR_MUSCLES, PRIORITY_AREAS, areaKey, priorityAreas, weeklyCoverage, type PriorityArea } from './priority.js';
import { chooseTemplate, composeFromTemplate, slotSeconds } from './templates.js';

export interface WhyLine {
  /** Stable id for an icon: schedule, goal, priority, coverage, consistency, equipment, restriction, time, cardio. */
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
}

export interface WhyPlan {
  lines: WhyLine[];
  /** Weekly sets for each major muscle and any priority area, this plan vs a balanced week. */
  coverage: { key: string; label: string; sets: number; balanced: number; sessions: number; priority: boolean }[];
  minutes: { min: number; max: number; cap: number };
}

const SPLIT: Record<string, string> = {
  full_body_2: 'two full-body sessions',
  full_body_3: 'three full-body sessions',
  upper_lower_4: 'an upper/lower split',
  hybrid_5: 'upper, lower, push, pull and legs days',
  hybrid_6: 'upper, lower, push, pull and two leg days',
};
const GOAL: Record<Goal, string> = { muscle_gain: 'Build muscle', strength: 'Get stronger', fat_loss: 'Lose fat', maintenance: 'Stay fit' };
const EXPERIENCE: Record<Experience, string> = { beginner: 'new to training', returning: 'coming back', intermediate: '1–3 years in', experienced: '3+ years in' };
const MUSCLE: Partial<Record<Target, string>> = { chest: 'Chest', lats: 'Lats', upper_back: 'Upper back', side_delts: 'Shoulders', quads: 'Front thighs', hamstrings: 'Back of thighs', glutes: 'Glutes' };
const RESTRICTION_TEXT: Record<string, string> = {
  avoid_heavy_straining: 'Avoid heavy straining',
  high_blood_pressure: 'High blood pressure',
  no_jumping: 'No jumping',
  no_floor_work: 'No lying on the floor',
};

const round = (n: number) => Math.round(n * 10) / 10;

export function explainPlan(x: WhyInput): WhyPlan {
  const lines: WhyLine[] = [];
  const ctx = x.venue === 'gym' ? x.gymCtx : x.homeCtx;
  const cov = weeklyCoverage(x.program, x.catalog, x.venue);
  const base = { daysPerWeek: x.daysPerWeek, experience: x.experience, primaryGoal: x.primaryGoal, goals: x.goals, gymCtx: x.gymCtx, homeCtx: x.homeCtx, catalog: x.catalog, sessionMinutes: x.sessionMinutes };
  const balanced = composeFromTemplate({ ...base, focusAreas: [] });
  const balCov = weeklyCoverage(balanced, x.catalog, x.venue);

  // Schedule → split
  const template = chooseTemplate(x.daysPerWeek, x.experience);
  const twice = MAJOR_MUSCLES.filter((m) => (cov[m]?.sessions ?? 0) >= 2).length;
  lines.push({
    kind: 'schedule',
    title: `${x.daysPerWeek} day${x.daysPerWeek === 1 ? '' : 's'} a week → ${SPLIT[template] ?? `${x.program.slots.length} sessions`}`,
    detail: twice === MAJOR_MUSCLES.length ? 'Every major muscle gets trained at least twice a week.' : `${twice} of ${MAJOR_MUSCLES.length} major muscles get trained twice a week; the rest once, limited by your days or kit.`,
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
    detail: `Main lifts use ${lo}–${hi} reps, stopping about ${rir} rep${rir === 1 ? '' : 's'} before failure.${x.goals.includes('fat_loss') ? ' Each session ends with 10 min of steady cardio.' : ''}`,
  });

  // Priority area(s): the same areas the plan builder used (at most two).
  const areas = priorityAreas(x.focusAreas);
  const keys: { key: string; label: string; targets: Target[]; priority: boolean }[] = [
    ...areas.map((a) => ({ key: a, label: PRIORITY_AREAS[a].label, targets: PRIORITY_AREAS[a].targets, priority: true })),
    ...MAJOR_MUSCLES.filter((m) => !areas.some((a) => PRIORITY_AREAS[a].targets.includes(m))).map((m) => ({ key: m, label: MUSCLE[m]!, targets: [m], priority: false })),
  ];
  // One set of rows feeds both the chart and the sentences, so they cannot disagree.
  const coverage = keys.map((k) => {
    const ck = k.priority ? areaKey(k.key as PriorityArea) : k.key;
    return { key: k.key, label: k.label, priority: k.priority, sets: round(cov[ck]?.direct ?? 0), balanced: round(balCov[ck]?.direct ?? 0), sessions: cov[ck]?.sessions ?? 0 };
  });
  const vs = (c: (typeof coverage)[number]) => `${c.label.toLowerCase()} ${c.sets} vs ${c.balanced}`;
  for (const c of coverage.filter((r) => r.priority)) {
    const pct = c.balanced > 0 ? Math.round((c.sets / c.balanced - 1) * 100) : 0;
    lines.push({
      kind: 'priority',
      title: `Priority: ${c.label}`,
      detail: c.sets > c.balanced
        ? `${c.sets} sets a week instead of ${c.balanced} (+${pct}%), spread over ${c.sessions} sessions.`
        : c.sets < c.balanced
          ? `${c.sets} sets a week instead of ${c.balanced}: your session time leaves no room for more.`
          : `Your kit has no extra ${c.label.toLowerCase()} exercises here, so the dose stays at ${c.sets} sets a week.`,
    });
  }
  if (areas.length) {
    const others = coverage.filter((r) => !r.priority);
    const down = others.filter((r) => r.sets < r.balanced);
    const up = others.filter((r) => r.sets > r.balanced);
    const parts: string[] = [];
    if (down.length) parts.push(`To fit your time, ${down.map(vs).join(', ')} get${down.length === 1 ? 's' : ''} fewer sets; ${down.length === 1 ? 'it is' : 'they are'} still trained.`);
    if (up.length) parts.push(`${up.map(vs).join(', ')} also get${up.length === 1 ? 's' : ''} more, from the extra priority exercises.`);
    lines.push({
      kind: 'coverage',
      title: 'The rest of your body stays covered',
      detail: parts.length ? parts.join(' ') : 'Every other major muscle keeps its usual weekly sets.',
    });
  } else {
    lines.push({ kind: 'coverage', title: 'Balanced', detail: 'No area is prioritised; work is spread evenly across your body.' });
  }

  // Consistency: anchors that repeat for measuring progress
  const anchors = [...new Set(x.program.slots.flatMap((s) => s.items).filter((i) => i.role === 'anchor').map((i) => (x.venue === 'gym' ? i.gymExerciseId : i.homeExerciseId) ?? i.gymExerciseId ?? i.homeExerciseId))]
    .map((id) => (id ? x.catalog.get(id)?.name : undefined))
    .filter((n): n is string => !!n);
  if (anchors.length) {
    lines.push({ kind: 'consistency', title: 'Same main lifts each week', detail: `${anchors.slice(0, 3).join(', ')}${anchors.length > 3 ? ` and ${anchors.length - 3} more` : ''} repeat so your progress shows.` });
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
      lines.push({
        kind: 'restriction',
        title: RESTRICTION_TEXT[r.code] ?? r.code,
        detail: (mine.length ? `Leaves out ${mine.slice(0, 3).join(', ')}${mine.length > 3 ? ` and ${mine.length - 3} more` : ''}; similar safer exercises take their place.` : 'None of your exercises needed changing.') + extra,
      });
    }
  }

  // Equipment
  if (ctx) {
    const inv = ctx.inventory;
    const kit = x.venue === 'gym'
      ? (inv.has('barbell') && inv.has('cable_station') && inv.has('leg_press') ? 'Standard gym' : 'Limited gym equipment')
      : [inv.has('mini_loop_band') && 'mini bands', (inv.has('long_loop_band') || inv.has('tube_band_handles')) && 'long bands', inv.has('dumbbell') && 'dumbbells'].filter(Boolean).join(', ') || 'bodyweight only';
    const missing = MAJOR_MUSCLES.filter((m) => (cov[m]?.direct ?? 0) === 0);
    const tip = x.venue === 'home' && missing.some((m) => m === 'lats' || m === 'side_delts' || m === 'upper_back')
      ? ' Long bands with a door anchor, or dumbbells, would cover them.'
      : '';
    lines.push({
      kind: 'equipment',
      title: x.venue === 'gym' ? `Gym: ${kit}` : `Home: ${kit}`,
      detail: missing.length
        ? `Every exercise matches what you have. This kit can’t load ${missing.map((m) => MUSCLE[m]!.toLowerCase()).join(' or ')}, so they get no direct work here.${tip}`
        : 'Every exercise matches what you said you have there.',
    });
  }

  // Time
  const secs = x.program.slots.map((s) => slotSeconds(s, x.catalog));
  const min = Math.round(Math.min(...secs) / 60);
  const max = Math.round(Math.max(...secs) / 60);
  lines.push({
    kind: 'time',
    title: `Fits ${x.sessionMinutes} min`,
    detail: `Sessions run about ${min === max ? `${min}` : `${min}–${max}`} min, counting warm-up, setup, rests and moving between exercises.`,
  });

  return { lines, coverage, minutes: { min, max, cap: x.sessionMinutes } };
}


