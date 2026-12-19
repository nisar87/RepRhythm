/**
 * Ab wheel rollout: kneeling on a mat, hands on the wheel under the shoulders → rolled out, body straight
 * from knees to hands near the floor. No ab-wheel prop exists: a small plate held in the hands stands in
 * for the wheel (its centre is the grip, resting on the floor).
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HANDS_AND_KNEES } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const WHEEL_R = 9;
const KNEE = { x: 0, y: 7.5 };
const legs = { upper: 0, lower: -90, end: -60 };

function build(torso: number, thigh: number, head: number, wheelX: number | null): Pose {
  const p: Pose = {
    ...HANDS_AND_KNEES,
    anchor: { joint: 'nearKnee', ...KNEE },
    torso,
    head,
    nearLeg: { ...legs, upper: thigh },
    farLeg: { ...legs, upper: thigh },
  };
  const sh = solvePose(p).shoulder;
  const arm = reachArm(p, 'near', { x: wheelX ?? sh.x, y: WHEEL_R });
  return { ...p, nearArm: arm, farArm: arm };
}

export const abWheelRollout: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(66, 0, 60, null),
  finish: build(74, -74, 80, 148),
  props: [
    { type: 'mat', attach: 'fixed', at: { x: 60, y: 0 }, length: 200 },
    { type: 'plate', attach: 'hands', size: WHEEL_R },
  ],
  motionChecked: false,
  labels: { start: 'Kneel', finish: 'Roll out' },
  depth: 4,
  motion: 'hands',
};
export default abWheelRollout;
