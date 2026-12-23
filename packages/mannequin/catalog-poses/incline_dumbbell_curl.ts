/** Incline dumbbell curl: reclined on a bench set about 45-60°, feet flat, arms hanging straight down behind the torso line → dumbbells curled up while the upper arms stay hanging. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const SEAT_TOP = 46;
const TORSO = -40; // backrest about 50° above horizontal
const PELVIS = { x: 0, y: SEAT_TOP + 9 };

function build(lower: number): Pose {
  const p: Pose = { ...SEATED, anchor: { joint: 'pelvis', ...PELVIS }, torso: TORSO, head: -20 };
  const leg = reachLeg(p, 'near', { x: 58, y: 6 });
  const arm = { upper: 0, lower };
  return { ...p, nearLeg: leg, farLeg: leg, nearArm: arm, farArm: arm };
}

export const inclineDumbbellCurl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(4),
  finish: build(130),
  labels: { start: 'Arms hang', finish: 'Curl' },
  depth: 6,
  motion: 'hands',
  props: [
    { type: 'incline_bench', attach: 'fixed', at: { x: -6, y: SEAT_TOP }, angle: 40, length: 80 },
    { type: 'dumbbell', attach: 'hands', angle: 90, size: 10 },
  ],
  motionChecked: false,
};
export default inclineDumbbellCurl;
