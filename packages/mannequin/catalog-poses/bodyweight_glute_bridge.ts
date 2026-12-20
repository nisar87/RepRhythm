import type { PoseSet } from '@reprhythm/contracts';
import bandBridge from './mini_band_glute_bridge.js';

export default {
  ...bandBridge,
  props: bandBridge.props.filter((prop) => prop.type !== 'mini_loop_band'),
} satisfies PoseSet;
