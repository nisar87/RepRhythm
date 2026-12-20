import type { PoseSet } from '@reprhythm/contracts';
import base from './long_band_standing_leg_curl.js';


export default {
  ...base,
  finish: { ...base.finish, nearLeg: { upper: -5, lower: -55, end: 10 } },
  props: [
    ...base.props.filter((prop) => prop.type === 'chair'),
    { type: 'long_loop_band', attach: 'near_ankle', anchor: { x: 10, y: 1 } },
  ],
} satisfies PoseSet;
