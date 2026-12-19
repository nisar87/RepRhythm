/** Mini-band glute bridge on a mat: band just above the knees, hips down → hips up. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HOOK_LYING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const SHOULDER = { x: 0, y: 11 };
const ANKLE = { x: 95, y: 6 };

function build(torso: number): Pose {
  const p: Pose = { ...HOOK_LYING, anchor: { joint: 'shoulder', ...SHOULDER }, torso, head: -86 };
  const leg = reachLeg(p, 'near', ANKLE);
  // Arms lie along the floor beside the body, palms down.
  const arm = { upper: 85, lower: 87, end: 90 };
  return { ...p, nearLeg: leg, farLeg: leg, nearArm: arm, farArm: arm };
}

export const gluteBridge: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(-90),
  finish: build(-114),
  props: [
    { type: 'mat', attach: 'fixed', at: { x: 45, y: 0 }, length: 190 },
    { type: 'mini_loop_band', attach: 'knees' },
  ],
  motionChecked: false,
  labels: { start: 'Hips down', finish: 'Hips up' },
  depth: 7,
  motion: 'hips',
};
export default gluteBridge;
