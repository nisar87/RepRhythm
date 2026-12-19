/** Standing dumbbell hammer curl: dumbbells at the sides, palms in → both curled to shoulder height, palms still facing in. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const down = { upper: 0, lower: 3 };
const up = { upper: 8, lower: 140 };

const start: Pose = { ...STANDING, nearArm: down, farArm: down };
const finish: Pose = { ...STANDING, nearArm: up, farArm: up };

export const hammerCurl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'dumbbell', attach: 'hands' }],
  motionChecked: false,
  labels: { start: 'Arms down', finish: 'Curl' },
  depth: 0,
  motion: 'hands',
};
export default hammerCurl;
