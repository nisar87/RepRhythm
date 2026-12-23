/** Single-arm cable pulldown: the close-grip pulldown path with one handle; the cable runs to the working (near) hand. */
import type { PoseSet } from '@reprhythm/contracts';
import base from './close_grip_lat_pulldown.js';

const rest = { upper: 6, lower: 60 };
export default {
  ...base,
  start: { ...base.start, farArm: rest },
  finish: { ...base.finish, farArm: rest },
  props: base.props!.map((p) => (p.type === 'cable' && p.attach === 'hands' ? { ...p, attach: 'near_hand' as const } : p)),
  labels: { start: 'One arm up', finish: 'Elbow to side' },
} satisfies PoseSet;
