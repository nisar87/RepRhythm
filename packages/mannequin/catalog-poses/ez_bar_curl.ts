/** Standing EZ-bar curl: arms straight, EZ bar on the angled grips in front of the thighs → curled to shoulder height, upper arms vertical. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const down = { upper: 4, lower: 10 };
const up = { upper: 8, lower: 145 };

const start: Pose = { ...STANDING, nearArm: down, farArm: down };
const finish: Pose = { ...STANDING, nearArm: up, farArm: up };

export const ezBarCurl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'ez_bar', attach: 'hands' }],
  motionChecked: false,
  labels: { start: 'Arms down', finish: 'Curl' },
  depth: 0,
  motion: 'hands',
};
export default ezBarCurl;
