/**
 * Long-band overhead pulldown (front view): arms straight overhead holding a long band a little wider than the
 * shoulders → band pulled apart as the elbows drive down to the sides (W shape), hands at head height.
 * Both hands move, so the band is drawn as a loop between the hands (as in band_pull_apart).
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const base: Pose = { ...STANDING, anchor: { joint: 'nearHeel', x: 0, y: 0 } };

const start: Pose = {
  ...base,
  nearArm: { upper: 162, lower: 164 },
  farArm: { upper: 162, lower: 164 },
};
const finish: Pose = {
  ...base,
  nearArm: { upper: 50, lower: 160 },
  farArm: { upper: 50, lower: 160 },
};

export const longBandOverheadPulldown: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mini_loop_band', attach: 'hands' }],
  motionChecked: false,
  labels: { start: 'Arms up', finish: 'Pull apart' },
  depth: 0,
  motion: 'hands',
};
export default longBandOverheadPulldown;
