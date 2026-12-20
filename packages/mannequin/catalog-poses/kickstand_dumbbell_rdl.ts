import { SEGMENT, type Pose, type PoseSet } from '@reprhythm/contracts';
import rdl from './dumbbell_romanian_deadlift.js';
import { reachLeg } from '../src/ik.js';
import { limbDir } from '../src/kinematics.js';

const footAngle = 46;
const foot = limbDir(footAngle);
const up = limbDir(footAngle + 90);
const ankle = {
  x: -16 - foot.x * SEGMENT.toeFront + up.x * SEGMENT.ankleHeight,
  y: -foot.y * SEGMENT.toeFront + up.y * SEGMENT.ankleHeight,
};

function setBackFoot(pose: Pose): Pose {
  return { ...pose, farLeg: reachLeg(pose, 'far', ankle, footAngle) };
}

export default {
  ...rdl,
  start: setBackFoot(rdl.start),
  finish: setBackFoot(rdl.finish),
  labels: { start: 'Back toes down', finish: 'Hinge' },
  depth: 8,
} satisfies PoseSet;
