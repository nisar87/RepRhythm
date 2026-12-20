/** Chair sit-to-stand: feet stay planted while the hips leave the seat. */
import { SEATED, STANDING, type PoseSet } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';

const arms = { upper: 68, lower: 75 };
const seated = { ...SEATED, torso: 16, nearArm: arms, farArm: arms };
const heel = solvePose(seated).near.heel;

const chairSitToStand: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: seated,
  finish: { ...STANDING, anchor: { joint: 'nearHeel', ...heel } },
  props: [{ type: 'chair', attach: 'fixed', at: { x: 0, y: 42 } }],
  motionChecked: false,
  labels: { start: 'Sit', finish: 'Stand tall' },
  depth: 0,
  motion: 'hips',
};

export default chairSitToStand;
