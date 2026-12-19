/** Cable curl: standing close to a low pulley, arms straight holding the bar underhand → curled to shoulder height, elbows by the sides. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const PULLEY = { x: 52, y: 10 };

const down = { upper: 4, lower: 12 };
const up = { upper: 8, lower: 145 };

const start: Pose = { ...STANDING, nearArm: down, farArm: down };
const finish: Pose = { ...STANDING, nearArm: up, farArm: up };

export const cableCurl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: 66, y: 0 }, height: 130 },
    { type: 'cable', attach: 'hands', anchor: PULLEY },
  ],
  motionChecked: false,
  labels: { start: 'Arms down', finish: 'Curl' },
  depth: 0,
  motion: 'hands',
};
export default cableCurl;
