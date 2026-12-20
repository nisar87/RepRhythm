import type { PoseSet } from '@reprhythm/contracts';
import base from './bodyweight_reverse_lunge.js';
import type { Pose } from '@reprhythm/contracts';

function rack<T extends Pose>(pose: T): T {
  const arm = { upper: -12 - pose.torso, lower: 175 - pose.torso, projected: true };
  return { ...pose, nearArm: arm, farArm: arm };
}

export default {
  ...base,
  start: rack(base.start),
  finish: rack(base.finish),
  props: [...base.props, { type: 'barbell', attach: 'upper_back' }],
} satisfies PoseSet;
