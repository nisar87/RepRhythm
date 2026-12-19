/**
 * Prone T raise: face down, arms straight out to the sides in a T resting on the floor
 * → both arms lifted a few centimetres, shoulder blades squeezed, forehead stays down.
 * Side view: the arms point out sideways (toward / away from the viewer), so the upper
 * arm is foreshortened and the arm reads as a short limb at shoulder level.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { LYING_PRONE } from '@reprhythm/contracts';

const base: Pose = { ...LYING_PRONE, anchor: { joint: 'shoulder', x: 0, y: 11 } };
const FS = 0.25; // whole arm points sideways, toward the viewer: a short stub at the shoulder

const start: Pose = {
  ...base,
  // Arms out to the sides on the floor (thumbs up).
  nearArm: { upper: 62, lower: 62, foreshorten: FS, foreshortenLower: FS },
  farArm: { upper: 62, lower: 62, foreshorten: FS, foreshortenLower: FS },
};
const finish: Pose = {
  ...base,
  // Arms lifted a few centimetres; chest and forehead stay down.
  nearArm: { upper: 100, lower: 100, foreshorten: FS, foreshortenLower: FS },
  farArm: { upper: 100, lower: 100, foreshorten: FS, foreshortenLower: FS },
};

export const proneTRaise: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mat', attach: 'fixed', at: { x: -55, y: 0 }, length: 210 }],
  motionChecked: false,
  labels: { start: 'Arms down', finish: 'Lift' },
  depth: 0,
  motion: 'hands',
};
export default proneTRaise;
