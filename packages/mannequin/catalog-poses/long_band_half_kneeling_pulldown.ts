import type { Pose, PoseSet } from '@reprhythm/contracts';
import base from './long_band_anchored_lat_pulldown.js';

function kneel(pose: Pose): Pose {
  return {
    ...pose,
    anchor: { joint: 'farKnee', x: 0, y: 7.5 },
    nearLeg: { upper: 90, lower: 0, end: 90 },
    farLeg: { upper: 0, lower: -90, end: -65 },
  };
}

export default {
  ...base,
  start: kneel(base.start),
  finish: kneel(base.finish),
  props: base.props.filter((prop) => prop.type !== 'chair'),
  depth: 5,
} satisfies PoseSet;
