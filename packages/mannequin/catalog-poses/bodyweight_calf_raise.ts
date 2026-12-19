/** Bodyweight calf raise on a step edge: balls of the feet on the step, heels dropped below it → up on the toes; one hand on a wall. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';

const STEP = 20;
const WALL_X = 38;

function build(footEnd: number): Pose {
  const leg = { upper: 0, lower: 0, end: footEnd };
  const p: Pose = { ...STANDING, anchor: { joint: 'nearToe', x: 0, y: STEP }, torso: 0, nearLeg: leg, farLeg: leg };
  const hand = reachArm(p, 'near', { x: WALL_X - 3, y: footEnd > 90 ? 125 : 135 });
  return { ...p, nearArm: hand, farArm: { upper: -4, lower: 0 } };
}

export const calfRaise: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(120),
  finish: build(48),
  props: [
    // Step: its back edge sits just under the balls of the feet so the heels hang off.
    { type: 'box', attach: 'fixed', at: { x: 13, y: STEP }, length: 40 },
    { type: 'wall', attach: 'fixed', at: { x: WALL_X, y: 0 } },
  ],
  motionChecked: false,
  labels: { start: 'Heels down', finish: 'Rise' },
  depth: 0,
  motion: 'feet',
};
export default calfRaise;
