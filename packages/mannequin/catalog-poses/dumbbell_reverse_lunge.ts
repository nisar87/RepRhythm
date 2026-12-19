/** Dumbbell reverse lunge: standing tall, a dumbbell in each hand → far foot stepped back, both knees ~90°, back knee just above the floor, torso upright. */
import type { Limb2, Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';
import { reachLeg } from '../src/ik.js';

const arms = { upper: 2, lower: 2 };
const start: Pose = { ...STANDING, torso: 0, head: 0, nearArm: arms, farArm: arms };

/** Back leg with the ankle at x, raised until the ball of the foot just touches the floor (heel up). */
function backLegOnToes(p: Pose, x: number): Limb2 {
  for (let y = 6; y < 40; y += 0.5) {
    const leg = reachLeg(p, 'far', { x, y });
    const withFoot = { ...leg, end: leg.lower + 118 };
    if (solvePose({ ...p, farLeg: withFoot }).far.toe.y >= 0) return withFoot;
  }
  throw new Error('no back-foot position found');
}

// Front (near) foot stays planted.
const lungeBase: Pose = { ...start, torso: 4, nearLeg: { upper: 88, lower: -4, end: 90 } };
const finish: Pose = { ...lungeBase, farLeg: backLegOnToes(lungeBase, -66) };

export const reverseLunge: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'dumbbell', attach: 'hands' }],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Step back' },
  depth: 0,
  motion: 'feet',
};
export default reverseLunge;
