/** Glute bridge march: holding a bridge with hips level → one knee lifted toward the chest, foot off the floor, hips stay up. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HOOK_LYING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const SHOULDER = { x: 0, y: 11 };
const ANKLE = { x: 95, y: 6 };
const TORSO = -114;

const bridge: Pose = (() => {
  const p: Pose = { ...HOOK_LYING, anchor: { joint: 'shoulder', ...SHOULDER }, torso: TORSO, head: -86 };
  const leg = reachLeg(p, 'near', ANKLE);
  const arm = { upper: 85, lower: 87, end: 90 };
  return { ...p, nearLeg: leg, farLeg: leg, nearArm: arm, farArm: arm };
})();

// Near leg lifts: thigh up toward vertical, knee kept bent ~90°.
const finish: Pose = { ...bridge, nearLeg: { upper: 178, lower: 90, end: 165 } };

export const gluteBridgeMarch: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: bridge,
  finish,
  props: [{ type: 'mat', attach: 'fixed', at: { x: 45, y: 0 }, length: 190 }],
  motionChecked: false,
  labels: { start: 'Bridge', finish: 'Lift knee' },
  depth: 7,
  motion: 'feet',
};
export default gluteBridgeMarch;
