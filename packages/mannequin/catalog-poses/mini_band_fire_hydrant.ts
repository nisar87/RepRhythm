/**
 * Mini band fire hydrant (side view, on all fours): band above the knees → near knee lifted out to the side
 * to about hip height, knee still bent. The lifted thigh points at the viewer, so it is foreshortened; the
 * shin stays pointing back at knee height. Torso level and still.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HANDS_AND_KNEES } from '@reprhythm/contracts';

/** The supporting (far) knee stays on the floor; the near leg lifts. */
const start: Pose = { ...HANDS_AND_KNEES, anchor: { joint: 'farKnee', x: 0, y: 7.5 } };

const finish: Pose = {
  ...start,
  nearLeg: { upper: -20, lower: -90, end: -60, foreshorten: 0.3 },
};

export const fireHydrant: PoseSet = {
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
  labels: { start: 'All fours', finish: 'Knee out' },
  depth: 0,
  motion: 'knees',
};
export default fireHydrant;
