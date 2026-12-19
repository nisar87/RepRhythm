/** Close-grip bench press: lying on a flat bench, hands shoulder-width; bar over the shoulders on straight arms → lowered to the lower chest with the elbows tucked. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { LYING_SUPINE } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const BENCH_TOP = 44;
const SHOULDER = { x: 0, y: BENCH_TOP + 11 };

function build(grip: { x: number; y: number }): Pose {
  const p: Pose = { ...LYING_SUPINE, anchor: { joint: 'shoulder', ...SHOULDER }, torso: -90, head: -88 };
  const withLegs: Pose = { ...p, nearLeg: { upper: 60, lower: -5, end: 85 }, farLeg: { upper: 60, lower: -5, end: 85 } };
  const leg = reachLeg(withLegs, 'near', { x: 88, y: 7 });
  const arm = reachArm({ ...withLegs, nearLeg: leg, farLeg: leg }, 'near', grip);
  return { ...withLegs, nearLeg: leg, farLeg: leg, nearArm: arm, farArm: arm };
}

export const closeGripBenchPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  // Tucked elbows: the bar touches lower on the chest and the elbows travel further toward the hips.
  start: build({ x: 5, y: SHOULDER.y + 62 }),
  finish: build({ x: 20, y: SHOULDER.y + 18 }),
  labels: { start: 'Arms straight', finish: 'Lower' },
  depth: 4,
  motion: 'hands',
  props: [
    { type: 'flat_bench', attach: 'fixed', at: { x: 22, y: BENCH_TOP }, length: 104 },
    { type: 'barbell', attach: 'hands', size: 13 },
  ],
  motionChecked: false,
};
export default closeGripBenchPress;
