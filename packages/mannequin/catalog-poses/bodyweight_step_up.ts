/** Bodyweight step-up: one whole foot on a step/stair, other foot on the floor → standing tall on the step, other foot lifted beside it. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const STEP = 38;
const TOP_ANKLE = { x: 22, y: STEP + 6 };
const FLOOR_ANKLE = { x: -22, y: 6 };

const start: Pose = (() => {
  const p: Pose = {
    ...STANDING,
    anchor: { joint: 'pelvis', x: -2, y: 86 },
    torso: 12,
    head: 6,
    nearArm: { upper: 4, lower: 12 },
    farArm: { upper: -10, lower: -2 },
  };
  return { ...p, nearLeg: reachLeg(p, 'near', TOP_ANKLE), farLeg: reachLeg(p, 'far', FLOOR_ANKLE, 90) };
})();

const finish: Pose = {
  ...STANDING,
  anchor: { joint: 'nearAnkle', ...TOP_ANKLE },
  torso: 2,
  nearArm: { upper: -6, lower: 0 },
  farArm: { upper: 6, lower: 10 },
  nearLeg: { upper: 0, lower: 0, end: 90 },
  farLeg: { upper: 32, lower: -18, end: 75 },
};

export const stepUp: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'box', attach: 'fixed', at: { x: 26, y: STEP }, length: 48 }],
  motionChecked: false,
  labels: { start: 'Foot up', finish: 'Stand tall' },
  depth: 6,
  motion: 'hips',
};
export default stepUp;
