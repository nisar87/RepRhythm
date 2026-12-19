/**
 * Frog pump: lying on the back, soles together close to the bum, knees dropped open; short hip lift.
 * Side view cannot show the knees falling open, so the picture shows the key cues it can:
 * heels pulled in close to the hips and a short-range hip lift.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HOOK_LYING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const SHOULDER = { x: 0, y: 11 };
const ANKLE = { x: 82, y: 6 };

function build(torso: number): Pose {
  const p: Pose = { ...HOOK_LYING, anchor: { joint: 'shoulder', ...SHOULDER }, torso, head: -86 };
  const leg = reachLeg(p, 'near', ANKLE, 100);
  const arm = { upper: 85, lower: 87, end: 90 };
  return { ...p, nearLeg: leg, farLeg: leg, nearArm: arm, farArm: arm };
}

export const frogPump: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(-90),
  finish: build(-106),
  props: [{ type: 'mat', attach: 'fixed', at: { x: 42, y: 0 }, length: 180 }],
  motionChecked: false,
  labels: { start: 'Hips down', finish: 'Pump up' },
  depth: 7,
  motion: 'hips',
};
export default frogPump;
