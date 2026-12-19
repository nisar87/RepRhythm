/** Single-leg glute bridge: one foot flat near the bum, other knee held toward the chest; hips down → hips up on one leg. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HOOK_LYING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const SHOULDER = { x: 0, y: 11 };
const ANKLE = { x: 92, y: 6 };
/** Lifted leg: hip flexed ~100° relative to the torso, knee bent ~90°. */
const HIP_FLEX = 100;

function build(torso: number): Pose {
  const p: Pose = { ...HOOK_LYING, anchor: { joint: 'shoulder', ...SHOULDER }, torso, head: -86 };
  const leg = reachLeg(p, 'near', ANKLE);
  const thigh = HIP_FLEX - torso;
  const lifted = { upper: thigh, lower: thigh - 90, end: thigh };
  const arm = { upper: 85, lower: 87, end: 90 };
  return { ...p, nearLeg: leg, farLeg: lifted, nearArm: arm, farArm: arm };
}

export const singleLegGluteBridge: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(-90),
  finish: build(-118),
  props: [{ type: 'mat', attach: 'fixed', at: { x: 45, y: 0 }, length: 190 }],
  motionChecked: false,
  labels: { start: 'Hips down', finish: 'Hips up' },
  depth: 7,
  motion: 'hips',
};
export default singleLegGluteBridge;
