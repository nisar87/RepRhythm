import type { PoseSet } from '@reprhythm/contracts';
import base from '../unloaded_side_lying_hip_abduction.js';

export function sideLyingCuff(kind: 'band' | 'cable'): PoseSet {
  const anchor = { x: 143, y: 8 };
  return {
    ...base,
    props: [
      ...base.props,
      kind === 'band'
        ? { type: 'wall', attach: 'fixed', at: anchor }
        : { type: 'weight_stack', attach: 'fixed', at: { x: 158, y: 0 }, height: 110 },
      { type: kind === 'cable' ? 'cable' : 'long_loop_band', attach: 'far_ankle', anchor },
      { type: 'ankle_cuff', attach: 'far_ankle' },
    ],
  };
}
