/** Smith machine hip thrust: upper back on a bench inside a Smith machine, padded bar on the hips rides its vertical rails; hips low → tabletop. The Smith frame is drawn with the rack prop (upright = rail, hook = safety stop). */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HOOK_LYING } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const BENCH_TOP = 42;
const SHOULDER = { x: 0, y: BENCH_TOP + 8 };
// Ankle under the knee at the top (thigh horizontal, shin vertical).
const ANKLE = { x: 52 + 44, y: 6 };

function build(torso: number, head: number): Pose {
  const p: Pose = { ...HOOK_LYING, anchor: { joint: 'shoulder', ...SHOULDER }, torso, head };
  const leg = reachLeg(p, 'near', ANKLE);
  const withLegs: Pose = { ...p, nearLeg: leg, farLeg: leg };
  // Hands hold the bar just in front of the hips.
  const sk = solvePose(withLegs);
  const fwd = { x: Math.cos((torso * Math.PI) / 180), y: -Math.sin((torso * Math.PI) / 180) };
  const bar = { x: sk.pelvis.x + fwd.x * 17 + 6, y: sk.pelvis.y + fwd.y * 17 };
  const arm = reachArm(withLegs, 'near', bar, 'natural', true);
  return { ...withLegs, nearArm: arm, farArm: arm };
}

export const smithHipThrust: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(-42, -15),
  finish: build(-92, -50),
  props: [
    { type: 'flat_bench', attach: 'fixed', at: { x: -30, y: BENCH_TOP }, length: 60 },
    { type: 'rack', attach: 'fixed', at: { x: 60, y: 0 }, height: 26 },
    { type: 'barbell', attach: 'hips', size: 20 },
  ],
  motionChecked: false,
  labels: { start: 'Hips down', finish: 'Drive up' },
  depth: 6,
  motion: 'hips',
};
export default smithHipThrust;
