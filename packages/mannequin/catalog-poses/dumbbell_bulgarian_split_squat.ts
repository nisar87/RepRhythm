/**
 * Dumbbell Bulgarian split squat: near (front) foot flat on the floor, top of the far (back) foot on a bench
 * behind, a dumbbell in each hand at the sides; tall split stance → front thigh about parallel, back knee just
 * above the floor.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const BENCH_TOP = 44;
// Back ankle rests on the bench with the top of the foot down (toes pointing back).
const BACK_ANKLE = { x: -74, y: BENCH_TOP + 6 };
const BACK_FOOT_END = -95;

function build(torso: number, front: { upper: number; lower: number }): Pose {
  const p: Pose = {
    ...STANDING,
    torso,
    head: Math.min(torso, 6),
    nearLeg: { ...front, end: 90 },
    nearArm: { upper: 2, lower: 2 },
    farArm: { upper: 2, lower: 2 },
  };
  const leg = reachLeg(p, 'far', BACK_ANKLE);
  // Toes pointed (top of the foot on the pad): foot nearly continues the shin line, but never past horizontal.
  return { ...p, farLeg: { ...leg, end: Math.max(leg.lower + 20, BACK_FOOT_END) } };
}

export const bulgarianSplitSquat: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(3, { upper: 22, lower: -4 }),
  finish: build(12, { upper: 86, lower: -12 }),
  props: [
    { type: 'flat_bench', attach: 'fixed', at: { x: -100, y: BENCH_TOP }, length: 70 },
    { type: 'dumbbell', attach: 'hands' },
  ],
  motionChecked: false,
  labels: { start: 'Split stance', finish: 'Lower' },
  depth: 0,
  motion: 'hips',
};
export default bulgarianSplitSquat;
