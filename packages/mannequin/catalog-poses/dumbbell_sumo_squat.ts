/**
 * Dumbbell sumo squat, side view: one dumbbell held vertically in both hands, arms long, hanging between the
 * legs; standing tall → squat with thighs near parallel, torso fairly upright, dumbbell hanging straight down
 * just above the floor. (Front view would show the wide stance, but the renderer cannot show a squat's knee bend
 * from the front, so the width is only hinted with a small three-quarter offset.)
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';
import { reachArm } from '../src/ik.js';

/** Arms long, hands together on the dumbbell straight below the shoulders. */
function hang(p: Pose, dx = 0): Pose {
  const sk = solvePose(p);
  const arm = reachArm(p, 'near', { x: sk.shoulder.x + dx, y: sk.shoulder.y - 63.5 }, 'natural', true);
  return { ...p, nearArm: arm, farArm: arm };
}

const start = hang({ ...STANDING, torso: 0, head: 0 }, 4);
const legs = { upper: 76, lower: -28, end: 90 };
const finish = hang({ ...STANDING, torso: 22, head: 8, nearLeg: legs, farLeg: legs }, 1);

export const dumbbellSumoSquat: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'dumbbell', attach: 'near_hand', angle: 0, size: 12 }],
  motionChecked: false,
  labels: { start: 'Stand wide', finish: 'Squat' },
  depth: 10,
  motion: 'hips',
};
export default dumbbellSumoSquat;
