/**
 * Block-to-block exercise rotation (D-39).
 *
 * Growth comes from progressive overload; variation adds regional growth and keeps
 * training engaging, but changing too often costs strength progress (Kassiano et al. 2022
 * systematic review; Fonseca et al. 2014; Baz-Valle et al. 2019). So:
 *  - accessories change every block, secondary lifts every 2 blocks, main lifts every 3;
 *  - a main or secondary lift that stalled (three sessions, no progress) changes at the
 *    next block boundary instead of waiting;
 *  - replacements come only from the pre-decided, research-ranked swap choices (fit "close"
 *    or "good") or the reviewed rule fallback, filtered by equipment, limits, pain reports
 *    and hidden exercises — exactly what a manual swap would offer. No Claude call.
 * Everything is derived from the block number and logged history, so the plan is stable
 * within a block and needs no stored state.
 */
import type { Exercise, Experience, LoadType, ProgramBody, ProgramItem, Role } from '@reprhythm/contracts';
import { addDays } from './dates.js';
import { rankedSubstitutes, type CatalogView, type PlanningContext } from './eligibility.js';
import { detectSituation } from './decisions.js';
import { patternAccepts } from './templates.js';
import type { ExerciseHistoryEntry } from './progression.js';
import { resolveItemExercise } from './builder.js';

/** Blocks an exercise stays before it rotates, by role. Warm-ups and cardio never rotate. */
export const ROTATION_EVERY: Partial<Record<Role, number>> = { accessory: 1, secondary: 2, primary: 3, anchor: 3 };
/** Variants per item, the planned exercise included. */
const CYCLE = 3;
/** Beginners gain most from repeating and learning a movement, so they rotate half as often. */
const SLOWER_FOR: readonly Experience[] = ['beginner'];

/** How heavily an exercise can be loaded: a rotation never moves down this scale. */
const LOAD_RANK: Record<LoadType, number> = { external_kg: 3, machine_kg: 3, assisted_kg: 2, band_level: 1, bodyweight: 1, none: 0 };
const LEVEL_RANK = { beginner: 0, intermediate: 1, advanced: 2 } as const;
const levelOf = (e: Exercise) => LEVEL_RANK[e.level as keyof typeof LEVEL_RANK] ?? 0;

/** A variant is as demanding as the planned exercise: same or heavier load type; for lifts, no easier level unless it's a machine. */
export function holdsLoad(base: Exercise, e: Exercise, role: Role): boolean {
  if (LOAD_RANK[e.load.type] < LOAD_RANK[base.load.type]) return false;
  const lift = role === 'anchor' || role === 'primary' || role === 'secondary';
  if (lift && levelOf(e) < levelOf(base) && e.load.type !== 'machine_kg') return false;
  return true;
}

export interface RotationInput {
  program: ProgramBody;
  startDate: string;
  block: number;
  slotIndex: number;
  ctx: PlanningContext;
  catalog: CatalogView;
  /** Newest-first history per exercise id. */
  historyFor: (exerciseId: string) => readonly ExerciseHistoryEntry[];
  experience?: Experience;
}

/** The planned exercise and its research-ranked variants for one item, here. */
export function variantsFor(item: ProgramItem, ctx: PlanningContext, catalog: CatalogView, avoid: ReadonlySet<string>): Exercise[] {
  const c: PlanningContext = { ...ctx, exclude: new Set([...(ctx.exclude ?? []), ...avoid]) };
  const base = resolveItemExercise(item, { ctx: c, catalog }).exercise;
  if (!base) return [];
  const out: Exercise[] = [base];
  const ranked = rankedSubstitutes({ from: base, role: item.role, ctx: c, catalog, limit: 8 });
  for (const r of ranked) {
    if (out.length >= CYCLE) break;
    if (r.fit === 'acceptable') continue;
    const e = r.exercise;
    if (!patternAccepts(ctx.setting, item.pattern, e)) continue;
    if (!e.primaryTargets.some((t) => item.targets.includes(t))) continue;
    if (e.execution.mode !== base.execution.mode) continue;
    if (!holdsLoad(base, e, item.role)) continue;
    // A heavy main lift stays a heavy main lift: leg press can become hack squat, never goblet squat.
    if ((item.role === 'anchor' || item.role === 'primary') && base.roles.includes('anchor') && !e.roles.includes('anchor')) continue;
    // Bodyweight and band versions of the same movement mostly differ in difficulty (knee or
    // incline push-up), not angle: those rotate only to a different movement family.
    if (LOAD_RANK[e.load.type] <= LOAD_RANK.band_level && e.familyId === base.familyId) continue;
    if (out.some((o) => o.id === e.id)) continue;
    out.push(e);
  }
  return out;
}

/**
 * The exercise for a turn. Turn 0 is the planned exercise. Later turns cycle only through the
 * most loadable variants, so once a home lunge has moved up to a dumbbell lunge it never goes back.
 */
export function variantAt(variants: readonly Exercise[], turn: number): Exercise | null {
  if (!variants.length) return null;
  if (turn === 0) return variants[0]!;
  const top = Math.max(...variants.map((v) => LOAD_RANK[v.load.type]));
  const pool = variants.filter((v) => LOAD_RANK[v.load.type] === top);
  return pool[0] === variants[0] ? pool[turn % pool.length]! : pool[(turn - 1) % pool.length]!;
}

/** Turn number (0 = the planned exercise) for an item in a block. */
function turnFor(item: ProgramItem, variants: readonly Exercise[], input: RotationInput): number {
  const base = ROTATION_EVERY[item.role];
  if (!base || variants.length < 2) return 0;
  const every = input.experience && SLOWER_FOR.includes(input.experience) ? base * 2 : base;
  let turn = 0;
  let sinceChange = 0;
  const weeks = input.program.blockWeeks;
  for (let b = 2; b <= input.block; b++) {
    sinceChange++;
    const boundary = addDays(input.startDate, (b - 1) * weeks * 7);
    const current = variantAt(variants, turn)!;
    const stalled = base > 1 && detectSituation(input.historyFor(current.id).filter((h) => h.localDate < boundary), item) === 'stalled_3';
    if (sinceChange >= every || stalled) {
      turn++;
      sinceChange = 0;
    }
  }
  return turn;
}

export interface RotatedItem {
  exerciseId: string;
  /** The exercise it takes over from this block. */
  fromId: string;
}

const ROLE_ORDER: readonly Role[] = ['anchor', 'primary', 'secondary', 'accessory'];
interface PoolInfo { pools: Map<string, Exercise[]>; phase: Map<string, number> }
const poolCache = new WeakMap<ProgramBody, WeakMap<PlanningContext, PoolInfo>>();

/**
 * Variant pools for every item in the program, built together so no two items rotate into the
 * same exercise: main lifts choose first, and an alternative is never an exercise the plan
 * already uses elsewhere. Items the plan itself repeats (the same exercise on two days) share
 * one pool and take turns through it, so each day still changes. Keyed "slotIndex:itemKey".
 */
function poolInfo(program: ProgramBody, ctx: PlanningContext, catalog: CatalogView): PoolInfo {
  const byCtx = poolCache.get(program) ?? new WeakMap<PlanningContext, PoolInfo>();
  poolCache.set(program, byCtx);
  const hit = byCtx.get(ctx);
  if (hit) return hit;
  const bases = new Map<string, string>();
  program.slots.forEach((slot, si) => {
    for (const item of slot.items) {
      const base = resolveItemExercise(item, { ctx, catalog }).exercise;
      if (base) bases.set(`${si}:${item.key}`, base.id);
    }
  });
  const planned = new Set(bases.values());
  const claimed = new Set<string>();
  const order = program.slots
    .flatMap((slot, si) => slot.items.map((item, ii) => ({ item, si, ii })))
    .filter((x) => ROLE_ORDER.includes(x.item.role))
    .sort((a, b) => ROLE_ORDER.indexOf(a.item.role) - ROLE_ORDER.indexOf(b.item.role) || a.si - b.si || a.ii - b.ii);
  const pools = new Map<string, Exercise[]>();
  const phase = new Map<string, number>();
  const byBase = new Map<string, { variants: Exercise[]; sharers: number }>();
  for (const { item, si } of order) {
    const key = `${si}:${item.key}`;
    const own = bases.get(key);
    if (!own) continue;
    const shared = byBase.get(own);
    if (shared) {
      pools.set(key, shared.variants);
      phase.set(key, shared.sharers++);
      continue;
    }
    const avoid = new Set([...planned, ...claimed]);
    avoid.delete(own);
    const variants = variantsFor(item, ctx, catalog, avoid);
    for (const v of variants.slice(1)) claimed.add(v.id);
    pools.set(key, variants);
    phase.set(key, 0);
    byBase.set(own, { variants, sharers: 1 });
  }
  const info = { pools, phase };
  byCtx.set(ctx, info);
  return info;
}

export function programPools(program: ProgramBody, ctx: PlanningContext, catalog: CatalogView): Map<string, Exercise[]> {
  return poolInfo(program, ctx, catalog).pools;
}

/** Item key → this block's exercise, for items that differ from the plan. */
export function rotationFor(input: RotationInput): Record<string, RotatedItem> {
  if (input.block < 2) return {};
  const si = input.slotIndex % input.program.slots.length;
  const slot = input.program.slots[si];
  if (!slot) return {};
  const { pools, phase } = poolInfo(input.program, input.ctx, input.catalog);
  const out: Record<string, RotatedItem> = {};
  for (const item of slot.items) {
    const key = `${si}:${item.key}`;
    const variants = pools.get(key);
    if (!variants?.length) continue;
    const turn = turnFor(item, variants, input);
    // A day sharing its exercise with an earlier day runs a step ahead, so the two differ.
    const pick = variantAt(variants, turn > 0 ? turn + (phase.get(key) ?? 0) : 0);
    if (pick && pick.id !== variants[0]!.id) out[item.key] = { exerciseId: pick.id, fromId: variants[0]!.id };
  }
  return out;
}

/**
 * What changed when this block started, across all sessions (for the block review);
 * with vsPlan, what differs from the original plan this block (for Why this plan?).
 */
export function blockChanges(input: Omit<RotationInput, 'slotIndex'>, nameOf: (id: string) => string, vsPlan = false): { from: string; to: string; day: string | null }[] {
  if (input.block < 2) return [];
  const seen = new Set<string>();
  const out: { from: string; to: string; day: string | null }[] = [];
  for (let s = 0; s < input.program.slots.length; s++) {
    const now = rotationFor({ ...input, slotIndex: s });
    const before = vsPlan ? {} : rotationFor({ ...input, block: input.block - 1, slotIndex: s });
    for (const item of input.program.slots[s]!.items) {
      const a = before[item.key]?.exerciseId ?? now[item.key]?.fromId ?? null;
      const b = now[item.key]?.exerciseId ?? before[item.key]?.fromId ?? null;
      const day = input.program.slots[s]!.title;
      if (!a || !b || a === b || seen.has(`${day}:${a}>${b}`)) continue;
      seen.add(`${day}:${a}>${b}`);
      out.push({ from: nameOf(a), to: nameOf(b), day });
    }
  }
  return out;
}

/** The program as it stands this block: each item names this block's exercise per setting. */
export function rotatedBody(
  input: Omit<RotationInput, 'slotIndex' | 'ctx'> & { gymCtx: PlanningContext | null; homeCtx: PlanningContext | null },
): ProgramBody {
  if (input.block < 2) return input.program;
  return {
    ...input.program,
    slots: input.program.slots.map((slot, slotIndex) => {
      const gym = input.gymCtx ? rotationFor({ ...input, ctx: input.gymCtx, slotIndex }) : {};
      const home = input.homeCtx ? rotationFor({ ...input, ctx: input.homeCtx, slotIndex }) : {};
      return {
        ...slot,
        items: slot.items.map((item) => ({
          ...item,
          gymExerciseId: gym[item.key]?.exerciseId ?? item.gymExerciseId,
          homeExerciseId: home[item.key]?.exerciseId ?? item.homeExerciseId,
        })),
      };
    }),
  };
}
