/**
 * Cable fly: staggered stance a step in front of two shoulder-height pulleys; arms spread wide, elbows slightly bent
 * → hands together in front of the chest at shoulder height, torso leaning slightly forward.
 * Side view: the open start shows the arms swung back toward the pulleys (projected), the finish arms reaching forward.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const PULLEY = { x: -82, y: 140 };

const front: Pose = { ...STANDING, torso: 6, nearLeg: { upper: 14, lower: 6, end: 90 } };
// Back foot a step behind, heel slightly up (ball of the foot on the floor).
const stance: Pose = { ...front, farLeg: reachLeg(front, 'far', { x: -34, y: 11 }, 76) };

export const cableFly: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: { ...stance, nearArm: { upper: -84, lower: -74, projected: true }, farArm: { upper: -84, lower: -74, projected: true } },
  finish: { ...stance, torso: 12, nearArm: { upper: 78, lower: 92 }, farArm: { upper: 78, lower: 92 } },
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: PULLEY.x, y: 0 }, height: PULLEY.y + 6 },
    { type: 'cable', attach: 'hands', anchor: PULLEY },
  ],
  motionChecked: false,
  labels: { start: 'Arms wide', finish: 'Hug' },
  depth: 6,
  motion: 'hands',
};
export default cableFly;
