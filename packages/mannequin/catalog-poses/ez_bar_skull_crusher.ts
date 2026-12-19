/** EZ-bar skull crusher: lying on a flat bench, arms straight and angled slightly back over the head → elbows bent, bar lowered just behind the top of the head; upper arms unchanged. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { LYING_SUPINE } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const BENCH_TOP = 44;
const SHOULDER = { x: 0, y: BENCH_TOP + 11 };
const UPPER = 196; // upper arm pointing up and slightly back toward the head

function build(lower: number): Pose {
  const p: Pose = { ...LYING_SUPINE, anchor: { joint: 'shoulder', ...SHOULDER }, torso: -90, head: -88 };
  const withLegs: Pose = { ...p, nearLeg: { upper: 60, lower: -5, end: 85 }, farLeg: { upper: 60, lower: -5, end: 85 } };
  const leg = reachLeg(withLegs, 'near', { x: 88, y: 7 });
  const arm = { upper: UPPER, lower };
  return { ...withLegs, nearLeg: leg, farLeg: leg, nearArm: arm, farArm: arm };
}

export const skullCrusher: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(UPPER),
  finish: build(UPPER + 100),
  labels: { start: 'Arms straight', finish: 'Lower' },
  depth: 4,
  motion: 'hands',
  props: [
    { type: 'flat_bench', attach: 'fixed', at: { x: 18, y: BENCH_TOP }, length: 112 },
    { type: 'ez_bar', attach: 'hands', size: 12 },
  ],
  motionChecked: false,
};
export default skullCrusher;
