/** Wall press-up with hands staying in the same place across both poses. */
import { STANDING, type Pose, type PoseSet } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';

const wallX = 99;
const hand = { x: wallX - 2, y: 137 };

function leaning(angle: number): Pose {
  const leg = { upper: -angle, lower: -angle, end: 90 };
  const pose: Pose = { ...STANDING, torso: angle, nearLeg: leg, farLeg: leg };
  const arm = reachArm(pose, 'near', hand);
  return { ...pose, nearArm: arm, farArm: arm };
}

const wallPushUp: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: leaning(12),
  finish: leaning(27),
  props: [{ type: 'wall', attach: 'fixed', at: { x: wallX, y: 0 } }],
  motionChecked: false,
  labels: { start: 'Arms long', finish: 'Lower' },
  depth: 0,
  motion: 'hips',
};

export default wallPushUp;
