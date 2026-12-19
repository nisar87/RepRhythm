/** Long-band anchored row: facing a chest-height door anchor, arms straight holding a taut band → hands pulled to the lower ribs, elbows behind the torso. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';

const ANCHOR = { x: 125, y: 126 };

// Tall torso, soft knees, feet hip-width.
const base: Pose = {
  ...STANDING,
  torso: 2,
  nearLeg: { upper: 6, lower: -2, end: 90 },
  farLeg: { upper: 6, lower: -2, end: 90 },
};
// Arms straight forward, pointing along the band toward the anchor.
const reachArmStraight = { upper: 82, lower: 83 };
const start: Pose = { ...base, nearArm: reachArmStraight, farArm: reachArmStraight };

const rowArm = reachArm(base, 'near', { x: 22, y: 110 });
const finish: Pose = { ...base, nearArm: rowArm, farArm: rowArm };

export const longBandAnchoredRow: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'wall', attach: 'fixed', at: { x: ANCHOR.x, y: 0 } },
    { type: 'long_loop_band', attach: 'hands', anchor: ANCHOR },
  ],
  motionChecked: false,
  labels: { start: 'Arms long', finish: 'Row' },
  depth: 0,
  motion: 'hands',
};
export default longBandAnchoredRow;
