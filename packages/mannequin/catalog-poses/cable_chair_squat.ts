import type { PoseSet } from '@reprhythm/contracts';
import base from './chair_sit_to_stand.js';

const hold = { upper: 10, lower: 151 };

export default {
  ...base,
  start: { ...base.finish, nearArm: hold, farArm: hold },
  finish: { ...base.start, nearArm: hold, farArm: hold },
  props: [
    ...base.props,
    { type: 'weight_stack', attach: 'fixed', at: { x: 158, y: 0 }, height: 132 },
    { type: 'cable', attach: 'hands', anchor: { x: 144, y: 12 } },
  ],
  labels: { start: 'Stand', finish: 'Sit down' },
} satisfies PoseSet;
