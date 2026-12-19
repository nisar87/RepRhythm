/**
 * Trap (hex) bar deadlift. There is no trap-bar prop: the hex bar is drawn as a plate end-on at the hands,
 * which in side view is where a hex bar's plates sit (beside the body, over mid-foot). Compared with the
 * conventional deadlift the grip is in line with the ankles (inside the bar, not in front of the shins),
 * hips sit lower and the torso is more upright.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';

const PLATE = 17;

const legs = { upper: 80, lower: -22, end: 90 };
const setupBase: Pose = { ...STANDING, torso: 48, head: 30, nearLeg: legs, farLeg: legs };
const arm = reachArm(setupBase, 'near', { x: 10, y: 26 });
const start: Pose = { ...setupBase, nearArm: arm, farArm: arm };

const finish: Pose = {
  ...STANDING,
  torso: -2,
  head: 0,
  nearArm: { upper: 0, lower: 0 },
  farArm: { upper: 0, lower: 0 },
};

export const trapBarDeadlift: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'barbell', attach: 'hands', size: PLATE }],
  motionChecked: false,
  labels: { start: 'Set up', finish: 'Stand' },
  depth: 0,
  motion: 'hips',
};
export default trapBarDeadlift;
