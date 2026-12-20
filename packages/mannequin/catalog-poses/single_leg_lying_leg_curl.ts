import type { PoseSet } from '@reprhythm/contracts';
import curl from './lying_leg_curl.js';

export default {
  ...curl,
  finish: { ...curl.finish, farLeg: curl.start.farLeg },
  props: curl.props.map((prop) => prop.type === 'machine_pad' ? { ...prop, attach: 'near_foot' } : prop),
  labels: { start: 'Legs long', finish: 'Curl one leg' },
  depth: 7,
} satisfies PoseSet;
