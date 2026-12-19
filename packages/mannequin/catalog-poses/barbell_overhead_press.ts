/** Standing barbell overhead press: bar on the front of the shoulders → pressed overhead, bar over mid-foot, body vertical. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';

const base: Pose = { ...STANDING, torso: 0 };

// Rack position: grip just in front of and level with the shoulders, elbows slightly forward.
const rackArm = reachArm(base, 'near', { x: 18, y: 150 });
const start: Pose = { ...base, nearArm: rackArm, farArm: rackArm };

// Lockout: bar straight above mid-foot, head through.
const topArm = reachArm(base, 'near', { x: 9, y: 209 });
const finish: Pose = { ...base, head: 3, nearArm: topArm, farArm: topArm };

export const overheadPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'barbell', attach: 'hands', size: 15 }],
  motionChecked: false,
  labels: { start: 'Rack', finish: 'Press' },
  depth: 0,
  motion: 'hands',
};
export default overheadPress;
