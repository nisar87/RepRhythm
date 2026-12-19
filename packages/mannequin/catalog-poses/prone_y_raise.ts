/** Prone Y raise: face down, arms overhead in a Y resting on the floor → both arms lifted a few centimetres, forehead stays down. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { LYING_PRONE } from '@reprhythm/contracts';

const base: Pose = { ...LYING_PRONE, anchor: { joint: 'shoulder', x: 0, y: 11 } };

const start: Pose = {
  ...base,
  // Arms overhead along the floor (thumbs up).
  nearArm: { upper: 84, lower: 84 },
  farArm: { upper: 84, lower: 84 },
};
const finish: Pose = {
  ...base,
  // Arms lifted a few centimetres; chest and forehead stay down.
  nearArm: { upper: 98, lower: 98 },
  farArm: { upper: 98, lower: 98 },
};

export const proneYRaise: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mat', attach: 'fixed', at: { x: -45, y: 0 }, length: 220 }],
  motionChecked: false,
  labels: { start: 'Arms down', finish: 'Lift' },
  depth: 0,
  motion: 'hands',
};
export default proneYRaise;
