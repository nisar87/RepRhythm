import type { PoseSet } from '@reprhythm/contracts';
import base from './low_cable_seated_knee_extension.js';

export default {
  ...base,
  props: base.props.filter((prop) => prop.type === 'chair'),
} satisfies PoseSet;
