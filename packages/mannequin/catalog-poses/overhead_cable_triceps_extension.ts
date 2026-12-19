/**
 * Overhead cable triceps extension: staggered stance facing away from a cable at about head height, leaning
 * forward, elbows bent and pointing forward by the head, rope behind the head → arms extended forward and
 * slightly up, elbows staying in place.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const STACK_X = -78;
const PULLEY = { x: STACK_X, y: 150 };
const TORSO = 24;
const UPPER = 150; // upper arm forward-up, elbows by the head

const front: Pose = { ...STANDING, torso: TORSO, head: 30, nearLeg: { upper: 22, lower: 10, end: 90 } };
const stance: Pose = { ...front, farLeg: reachLeg(front, 'far', { x: -42, y: 11 }, 76) };

export const overheadCableTricepsExtension: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: { ...stance, nearArm: { upper: UPPER, lower: UPPER + 140 }, farArm: { upper: UPPER, lower: UPPER + 140 } },
  finish: { ...stance, nearArm: { upper: UPPER, lower: UPPER + 4 }, farArm: { upper: UPPER, lower: UPPER + 4 } },
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: STACK_X, y: 0 }, height: PULLEY.y + 6 },
    { type: 'cable', attach: 'hands', anchor: PULLEY },
  ],
  motionChecked: false,
  labels: { start: 'Behind head', finish: 'Extend' },
  depth: 0,
  motion: 'hands',
};
export default overheadCableTricepsExtension;
