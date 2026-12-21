/**
 * Side-lying dumbbell lateral raise (front view: the figure lies on its near side, head to the
 * viewer's left, facing the viewer). Head rests on the bottom arm; top hand holds a dumbbell in
 * front of the top hip → top arm raised to about vertical, elbow slightly bent.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';

const T = -84;
const PELVIS = { x: 0, y: 17 };

function pose(topArm: { upper: number; lower: number }): Pose {
  return {
    anchor: { joint: 'pelvis', ...PELVIS },
    torso: T,
    head: T - 8,
    nearArm: { upper: 91, lower: 91 },
    farArm: topArm,
    nearLeg: { upper: -90, lower: -90 },
    farLeg: { upper: 92, lower: 92 },
  };
}

export const sideLyingDumbbellLateralRaise: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start: pose({ upper: 86, lower: 86 }),
  finish: pose({ upper: 176, lower: 182 }),
  props: [
    { type: 'mat', attach: 'fixed', at: { x: 0, y: 0 }, length: 200 },
    { type: 'dumbbell', attach: 'far_hand', angle: 0, size: 9 },
  ],
  motionChecked: false,
  labels: { start: 'Weight at hip', finish: 'Raise' },
  depth: 0,
  motion: 'hands',
};
export default sideLyingDumbbellLateralRaise;
