import type { Pose, PoseSet } from '@reprhythm/contracts';
import row from './long_band_bent_over_row.js';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

function supportOnThigh(pose: Pose): Pose {
  const { hip, knee } = solvePose(pose).far;
  const support = { x: (hip.x + knee.x) / 2 + 5, y: (hip.y + knee.y) / 2 + 6 };
  return { ...pose, farArm: reachArm(pose, 'far', support) };
}

export default {
  ...row,
  start: supportOnThigh(row.start),
  finish: supportOnThigh(row.finish),
  props: [{ type: 'long_loop_band', attach: 'near_hand', anchor: { x: 9, y: 1 } }],
  labels: { start: 'Reach down', finish: 'Row one arm' },
  depth: 7,
} satisfies PoseSet;
