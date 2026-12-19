/** Standing barbell curl: arms straight, bar in front of the thighs → curled to shoulder height, upper arms vertical. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const down = { upper: 4, lower: 10 };
const up = { upper: 8, lower: 145 };

const start: Pose = { ...STANDING, nearArm: down, farArm: down };
const finish: Pose = { ...STANDING, nearArm: up, farArm: up };

export const barbellCurl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'barbell', attach: 'hands', size: 14 }],
  motionChecked: false,
  labels: { start: 'Arms down', finish: 'Curl' },
  depth: 0,
  motion: 'hands',
};
export default barbellCurl;
