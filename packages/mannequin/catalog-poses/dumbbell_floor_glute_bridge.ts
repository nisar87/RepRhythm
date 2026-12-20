import type { PoseSet } from '@reprhythm/contracts';
import base from './bodyweight_glute_bridge.js';
import { reachArm } from '../src/ik.js';
import { attachPoint } from '../src/props.js';
import { solvePose } from '../src/kinematics.js';
import type { Pose } from '@reprhythm/contracts';

function support(pose: Pose): Pose {
  const point = attachPoint(solvePose(pose), { type: 'dumbbell', attach: 'hips' });
  const arm = reachArm(pose, 'near', { x: point.x, y: point.y + 1 }, 'projected');
  return { ...pose, nearArm: arm, farArm: arm };
}

export default {
  ...base,
  start: support(base.start),
  finish: support(base.finish),
  props: [...base.props, { type: 'dumbbell', attach: 'near_hand', angle: 90, size: 8 }],
} satisfies PoseSet;
