/**
 * Landmine T-bar row: straddling a landmine bar, hips hinged so the torso is ~45°, back flat, knees soft,
 * arms straight holding a V-handle under the bar → handle rowed to the stomach, torso angle unchanged.
 * Approximation (no landmine prop): the bar is a lever (machine_handle with a pivot) running from the
 * floor pivot behind the lifter, between the legs, to the hands; the loaded end is a plate just ahead
 * of the handle.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const PIVOT = { x: -78, y: 4 };

const hinge: Pose = {
  ...STANDING,
  torso: 48,
  head: 30,
  nearLeg: { upper: 22, lower: -8, end: 90 },
  farLeg: { upper: 22, lower: -8, end: 90 },
};
const sk = solvePose(hinge);
const hang = { upper: 2, lower: 4 };
// Stomach: a little above the hip on the front of the torso.
const t = 0.32;
const stomach = {
  x: sk.pelvis.x + (sk.shoulder.x - sk.pelvis.x) * t + 13 * Math.cos((48 * Math.PI) / 180),
  y: sk.pelvis.y + (sk.shoulder.y - sk.pelvis.y) * t - 13 * Math.sin((48 * Math.PI) / 180),
};
const row = reachArm(hinge, 'near', stomach);

const start: Pose = { ...hinge, nearArm: hang, farArm: hang };
const finish: Pose = { ...hinge, nearArm: row, farArm: row };

export const landmineTBarRow: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'machine_handle', attach: 'hands', anchor: PIVOT },
    { type: 'plate', attach: 'hands', at: { x: 9, y: 4 }, size: 14 },
  ],
  motionChecked: false,
  labels: { start: 'Arms long', finish: 'Row' },
  depth: 0,
  motion: 'hands',
};
export default landmineTBarRow;
