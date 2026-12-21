/** Dumbbell overhead triceps extension: standing, one dumbbell held in both hands behind the head, elbows bent and pointing up → arms straight overhead. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const base: Pose = { ...STANDING, torso: 0, head: 6 };

const start: Pose = {
  ...base,
  // Elbows pointing up beside the head, forearms folded down behind it.
  nearArm: { upper: 158, lower: 305 },
  farArm: { upper: 158, lower: 305 },
};
const finish: Pose = {
  ...base,
  nearArm: { upper: 172, lower: 176 },
  farArm: { upper: 172, lower: 176 },
};

export const dumbbellOverheadTricepsExtension: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  // One dumbbell cupped in both hands under the top plate, hanging vertically below the grip.
  props: [{ type: 'dumbbell', attach: 'near_hand', angle: 0, size: 11, at: { x: 0, y: -10 } }],
  motionChecked: false,
  labels: { start: 'Behind head', finish: 'Extend' },
  depth: 0,
  motion: 'hands',
};
export default dumbbellOverheadTricepsExtension;
