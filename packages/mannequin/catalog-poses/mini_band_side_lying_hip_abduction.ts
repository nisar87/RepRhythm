/**
 * Mini band side-lying leg raise (front view: the figure lies on its near side = viewer's left side
 * of the body on the floor, head to the viewer's left, facing the viewer). Head rests on the bottom arm,
 * top hand on the top hip, band above the knees; legs stacked → top leg lifted ~35°.
 */
import type { Limb2, Pose, PoseSet } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';
import { attachPoint } from '../src/props.js';

/** Torso almost horizontal; the shoulder end sits a little higher because the shoulder is wider than the hip. */
const T = -84;
const PELVIS = { x: 0, y: 17 };

function pose(topLeg: number): Pose {
  // Front-view angles are absolute abduction: near (bottom) limbs use leftDir, far (top) limbs rightDir.
  const bottomLeg: Limb2 = { upper: -90, lower: -90 };
  return {
    anchor: { joint: 'pelvis', ...PELVIS },
    torso: T,
    head: T - 8,
    // Bottom arm reaches overhead along the floor; the head rests on it.
    nearArm: { upper: 91, lower: 91 },
    // Top hand rests on the top hip.
    farArm: { upper: 88, lower: 66 },
    nearLeg: bottomLeg,
    farLeg: { upper: topLeg, lower: topLeg },
  };
}

const start = pose(92);
const finish = pose(124);

/** Band: from the bottom knee (it stays put) to the top knee. */
const bottomKnee = attachPoint(solvePose(start, { view: 'front' }), { type: 'long_loop_band', attach: 'near_knee' });

export const sideLyingHipAbduction: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'mat', attach: 'fixed', at: { x: 0, y: 0 }, length: 200 },
    { type: 'long_loop_band', attach: 'far_knee', anchor: { x: bottomKnee.x, y: bottomKnee.y } },
  ],
  motionChecked: false,
  labels: { start: 'Legs stacked', finish: 'Lift top leg' },
  depth: 0,
  motion: 'feet',
};
export default sideLyingHipAbduction;
