/** Flat dumbbell bench press: lying on a bench, feet on the floor; dumbbells lowered beside the chest → pressed up. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { LYING_SUPINE } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const BENCH_TOP = 44;
const SHOULDER = { x: 0, y: BENCH_TOP + 11 };

function build(gripHeight: number, gripX: number): Pose {
  const p: Pose = { ...LYING_SUPINE, anchor: { joint: 'shoulder', ...SHOULDER }, torso: -90, head: -88 };
  const withLegs: Pose = { ...p, nearLeg: { upper: 60, lower: -5, end: 85 }, farLeg: { upper: 60, lower: -5, end: 85 } };
  const leg = reachLeg(withLegs, 'near', { x: 88, y: 7 });
  const arm = reachArm({ ...withLegs, nearLeg: leg, farLeg: leg }, 'near', { x: gripX, y: SHOULDER.y + gripHeight });
  return { ...withLegs, nearLeg: leg, farLeg: leg, nearArm: arm, farArm: arm };
}

export const benchPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(16, 16),
  finish: build(58, 12),
  labels: { start: 'Lower', finish: 'Press' },
  depth: 9,
  motion: 'hands',
  props: [
    { type: 'flat_bench', attach: 'fixed', at: { x: 22, y: BENCH_TOP }, length: 104 },
    { type: 'dumbbell', attach: 'hands', angle: 90, size: 11 },
  ],
  motionChecked: false,
};
export default benchPress;
