/**
 * Mini band clamshell (front view: lying on the near side, head to the viewer's left, facing the viewer).
 * Hips ~45° and knees ~90° bent: seen from the front, thigh and shin both point toward the viewer, so each
 * is foreshortened and the stacked legs look short. Band above the knees; feet stay together while the
 * top knee opens upward.
 */
import type { Limb2, Pose, PoseSet } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';
import { attachPoint } from '../src/props.js';

const T = -84;
const PELVIS = { x: 0, y: 17 };
/** Projected length of thigh/shin with hips 45° and knees 90° bent (cos 45°). */
const BENT = 0.7;

function pose(top: Limb2): Pose {
  return {
    anchor: { joint: 'pelvis', ...PELVIS },
    torso: T,
    head: T - 8,
    nearArm: { upper: 91, lower: 91 },
    farArm: { upper: 88, lower: 66 },
    // Bottom leg: knee bumped slightly up so the bend reads.
    nearLeg: { upper: -97, lower: -83, foreshorten: BENT, foreshortenLower: BENT },
    farLeg: top,
  };
}

// Start: top leg resting on the bottom leg (knees together).
const start = pose({ upper: 81, lower: 99, foreshorten: BENT, foreshortenLower: BENT });
// Finish: top knee lifted; the ankle stays where it was (2·L·cos19.5° = 2·0.7·44·cos9°), so the feet keep touching.
// (Front-view knee range ±40° caps how far the knee can open in the drawing.)
const OPEN = 0.733;
const finish = pose({ upper: 109.5, lower: 70.5, foreshorten: OPEN, foreshortenLower: OPEN });

const bottomKnee = attachPoint(solvePose(start, { view: 'front' }), { type: 'long_loop_band', attach: 'near_knee' });

export const clamshell: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'mat', attach: 'fixed', at: { x: -10, y: 0 }, length: 180 },
    { type: 'long_loop_band', attach: 'far_knee', anchor: { x: bottomKnee.x, y: bottomKnee.y } },
  ],
  motionChecked: false,
  labels: { start: 'Knees together', finish: 'Open knee' },
  depth: 0,
  motion: 'knees',
};
export default clamshell;
