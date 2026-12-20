import type { PoseSet } from '@reprhythm/contracts';
import base from './mini_band_side_lying_hip_abduction.js';

export default {
  ...base,
  props: base.props.filter((prop) => prop.type === 'mat'),
} satisfies PoseSet;
