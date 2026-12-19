/** Mini band donkey kick: on hands and knees, band above the knees → one leg pressed up, knee at 90°, thigh level with the torso, sole to the ceiling. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HANDS_AND_KNEES } from '@reprhythm/contracts';

/** The supporting (far) knee stays on the floor; the near leg kicks. */
const start: Pose = { ...HANDS_AND_KNEES, anchor: { joint: 'farKnee', x: 0, y: 7.5 } };

const finish: Pose = {
  ...start,
  nearLeg: { upper: -96, lower: -184, end: -96 },
};


export const donkeyKick: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'mat', attach: 'fixed', at: { x: 20, y: 0 }, length: 150 },
    { type: 'mini_loop_band', attach: 'knees' },
  ],
  motionChecked: false,
  labels: { start: 'All fours', finish: 'Kick up' },
  depth: 0,
  motion: 'feet',
};
export default donkeyKick;
