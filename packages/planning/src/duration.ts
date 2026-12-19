import type { Exercise } from '@reprhythm/contracts';

export const TRANSITION_SECONDS = 45;
export const GENERIC_WARMUP_SECONDS = 300;

export interface Prescription {
  sets: number;
  repsMin: number | null;
  repsMax: number | null;
  durationSeconds: number | null;
  restSeconds: number;
}

/** Seconds for one exercise: setup + work + rest between sets + transition. */
export function itemSeconds(e: Exercise, p: Prescription): number {
  const sides = e.execution.perSide || e.execution.laterality === 'unilateral' ? 2 : 1;
  const reps = p.repsMin !== null && p.repsMax !== null ? (p.repsMin + p.repsMax) / 2 : 0;
  const work = p.durationSeconds !== null ? p.durationSeconds * (e.execution.perSide ? 2 : 1) : reps * e.execution.secondsPerRep * sides;
  return Math.round(e.execution.setupSeconds + p.sets * work + Math.max(0, p.sets - 1) * p.restSeconds + TRANSITION_SECONDS);
}
