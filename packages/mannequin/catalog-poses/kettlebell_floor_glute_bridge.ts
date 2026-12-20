import type { Pose, PoseSet } from '@reprhythm/contracts';
import base from './bodyweight_glute_bridge.js';
import { reachArm } from '../src/ik.js';
import { attachPoint } from '../src/props.js';
import { solvePose } from '../src/kinematics.js';

function steadyBell(pose: Pose): Pose {
  const hips = attachPoint(solvePose(pose), { type: 'dumbbell', attach: 'hips' });
  const arm = reachArm(pose, 'near', { x: hips.x, y: hips.y + 14 }, 'projected');
  return { ...pose, nearArm: arm, farArm: arm };
}

export default {
  ...base,
  start: steadyBell(base.start),
  finish: steadyBell(base.finish),
  props: [...base.props.filter((prop) => prop.type !== 'barbell'), { type: 'kettlebell', attach: 'near_hand', size: 7 }],
} satisfies PoseSet;
