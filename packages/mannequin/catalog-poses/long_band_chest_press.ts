/** Standing long-band chest press: band around the upper back, one end in each hand, split stance; hands beside the chest with elbows back → arms pressed straight forward at chest height. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

// Split stance: front (near) foot forward with a soft knee, back (far) foot behind on the ball of the foot.
function stance(): Pose {
  const p: Pose = {
    ...STANDING,
    anchor: { joint: 'nearHeel', x: 0, y: 0 },
    torso: 4,
    nearLeg: { upper: 14, lower: -6, end: 90 },
  };
  return { ...p, farLeg: { upper: -26, lower: -36, end: 45 } };
}
const base = stance();
const sh = solvePose(base).shoulder;
const CHEST_Y = Math.round(sh.y - 12);

function press(gripX: number): Pose {
  const arm = reachArm(base, 'near', { x: gripX, y: CHEST_Y });
  return { ...base, nearArm: arm, farArm: arm };
}

// The band runs from the hands back around the upper back (fixed point behind the shoulders).
const BACK = { x: Math.round(sh.x - 13), y: Math.round(sh.y - 6) };

export const longBandChestPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: press(sh.x + 16),
  finish: press(sh.x + 62.6),
  props: [{ type: 'long_loop_band', attach: 'hands', anchor: BACK }],
  motionChecked: false,
  labels: { start: 'Hands at chest', finish: 'Press' },
  depth: 8,
  motion: 'hands',
};
export default longBandChestPress;
