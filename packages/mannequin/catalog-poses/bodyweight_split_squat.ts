/** Bodyweight split squat: long split stance, back heel up, hands on hips; tall → straight down until the back knee is just above the floor. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const FRONT_ANKLE = { x: 30, y: 6 };
/** Back foot on the ball: with the foot angled 40° the toe touches the floor at this ankle height. */
const BACK_ANKLE = { x: -50, y: 19 };

function build(pelvis: { x: number; y: number }): Pose {
  const p: Pose = { ...STANDING, anchor: { joint: 'pelvis', ...pelvis }, torso: 2, head: 2 };
  const front = reachLeg(p, 'near', FRONT_ANKLE);
  const back0 = reachLeg(p, 'far', BACK_ANKLE);
  // On the ball of the back foot; the toes bend more as the knee drops.
  const back = { ...back0, end: Math.min(40, back0.lower + 125) };
  const arm = reachArm(p, 'near', { x: pelvis.x + 4, y: pelvis.y + 9 });
  return { ...p, nearLeg: front, farLeg: back, nearArm: arm, farArm: arm };
}

export const splitSquat: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build({ x: -8, y: 82 }),
  finish: build({ x: -10, y: 52 }),
  props: [],
  motionChecked: false,
  labels: { start: 'Split stance', finish: 'Lower' },
  depth: 0,
  motion: 'hips',
};
export default splitSquat;
