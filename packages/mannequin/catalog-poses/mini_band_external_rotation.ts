/**
 * Mini-band external rotation (front view): elbows bent to 90° at the sides, forearms pointing forward
 * (seen end-on) with a light mini loop around both wrists → forearms turned out to the sides while the
 * elbows stay tucked. Only the forearms move, which reads clearly from the front.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const base: Pose = { ...STANDING, anchor: { joint: 'nearHeel', x: 0, y: 0 } };

const start: Pose = {
  ...base,
  nearArm: { upper: 6, lower: 6, foreshortenLower: 0.25 },
  farArm: { upper: 6, lower: 6, foreshortenLower: 0.25 },
};
const finish: Pose = {
  ...base,
  // Elbows still by the ribs; forearms rotated out, now mostly seen side-on.
  nearArm: { upper: 6, lower: 80, foreshortenLower: 0.8 },
  farArm: { upper: 6, lower: 80, foreshortenLower: 0.8 },
};

export const miniBandExternalRotation: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mini_loop_band', attach: 'hands' }],
  motionChecked: false,
  labels: { start: 'Forearms in', finish: 'Turn out' },
  depth: 0,
  motion: 'hands',
};
export default miniBandExternalRotation;
