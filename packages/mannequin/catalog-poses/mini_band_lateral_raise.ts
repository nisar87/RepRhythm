/**
 * Mini-band bent-arm lateral raise (front view): elbows bent to 90° with the forearms pointing forward and
 * a light mini loop around both wrists → elbows lifted out to the sides. A mini loop stretches about two to
 * three times its length, so the bent-arm version keeps the wrists close enough for a real range.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const base: Pose = { ...STANDING, anchor: { joint: 'nearHeel', x: 0, y: 0 } };

const start: Pose = {
  ...base,
  // Elbows by the sides, forearms forward (seen end-on), loop snug.
  nearArm: { upper: 8, lower: 8, foreshortenLower: 0.25 },
  farArm: { upper: 8, lower: 8, foreshortenLower: 0.25 },
};
const finish: Pose = {
  ...base,
  // Elbows out to about 45°; forearms stay forward.
  nearArm: { upper: 45, lower: 45, foreshortenLower: 0.25 },
  farArm: { upper: 45, lower: 45, foreshortenLower: 0.25 },
};

export const miniBandLateralRaise: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mini_loop_band', attach: 'hands' }],
  motionChecked: false,
  labels: { start: 'Arms down', finish: 'Elbows out' },
  depth: 0,
  motion: 'hands',
};
export default miniBandLateralRaise;
