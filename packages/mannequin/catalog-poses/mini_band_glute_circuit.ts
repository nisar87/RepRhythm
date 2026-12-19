/**
 * Mini band glute circuit: one band above the knees for every move. Start = quarter squat ready to side-step
 * (hands on hips); finish = the glute-bridge station, hips up, on a mat.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HOOK_LYING, STANDING } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const quarterSquat: Pose = {
  ...STANDING,
  anchor: { joint: 'nearHeel', x: 40, y: 0 },
  torso: 22,
  head: 10,
  nearLeg: { upper: 40, lower: -18, end: 90 },
  farLeg: { upper: 40, lower: -18, end: 90 },
};
const start: Pose = (() => {
  // Hands on hips.
  const arm = reachArm(quarterSquat, 'near', { x: 40 + 5, y: 88 });
  return { ...quarterSquat, nearArm: arm, farArm: arm };
})();

const finish: Pose = (() => {
  const p: Pose = { ...HOOK_LYING, anchor: { joint: 'shoulder', x: 0, y: 11 }, torso: -114, head: -86 };
  const leg = reachLeg(p, 'near', { x: 95, y: 6 });
  const arm = { upper: 85, lower: 87, end: 90 };
  return { ...p, nearLeg: leg, farLeg: leg, nearArm: arm, farArm: arm };
})();

export const gluteCircuit: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'mat', attach: 'fixed', at: { x: 48, y: 0 }, length: 150 },
    { type: 'mini_loop_band', attach: 'knees' },
  ],
  motionChecked: false,
  labels: { start: 'Squat & step', finish: 'Bridge' },
  depth: 7,
  motion: 'none',
};
export default gluteCircuit;
