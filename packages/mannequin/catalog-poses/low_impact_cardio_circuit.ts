/**
 * Low-impact cardio circuit: two of its moves as the two frames.
 * Start: marching on the spot, one knee at hip height, opposite arm swinging forward.
 * Finish: the bodyweight-squat station, thighs about parallel, arms forward, heels flat.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const anchor = { joint: 'farHeel', x: 0, y: 0 } as const;

const start: Pose = {
  ...STANDING,
  anchor,
  torso: 2,
  // Near knee driven up to hip height; far leg is the standing leg.
  nearLeg: { upper: 88, lower: 2, end: 80 },
  farLeg: { upper: 0, lower: 0, end: 90 },
  // Opposite (far) arm swings forward, near arm back, elbows bent.
  farArm: { upper: 40, lower: 105 },
  nearArm: { upper: -30, lower: 40 },
};

const finish: Pose = {
  ...STANDING,
  anchor,
  torso: 40,
  head: 22,
  nearLeg: { upper: 84, lower: -33, end: 90 },
  farLeg: { upper: 84, lower: -33, end: 90 },
  // Arms reach forward for balance.
  nearArm: { upper: 84, lower: 86 },
  farArm: { upper: 84, lower: 86 },
};

export const lowImpactCardioCircuit: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [],
  motionChecked: false,
  labels: { start: 'March', finish: 'Squat' },
  depth: 6,
  motion: 'none',
};
export default lowImpactCardioCircuit;
