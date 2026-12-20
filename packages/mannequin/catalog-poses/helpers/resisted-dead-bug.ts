import type { Pose, PoseSet } from '@reprhythm/contracts';
import base from '../dead_bug.js';

export function resistedDeadBug(kind: 'cable' | 'long_loop_band'): PoseSet {
  const arm = { upper: 180, lower: 180 };
  const steady = (pose: Pose): Pose => ({ ...pose, nearArm: arm, farArm: arm });
  const anchor = { x: -107, y: 10 };

  return {
    ...base,
    start: steady(base.start),
    finish: steady(base.finish),
    props: [
      ...base.props,
      kind === 'cable'
        ? { type: 'weight_stack', attach: 'fixed', at: { x: -121, y: 0 }, height: 120 }
        : { type: 'wall', attach: 'fixed', at: { x: -107, y: 0 } },
      { type: kind, attach: 'hands', anchor },
    ],
    labels: { start: 'Knees up', finish: 'Reach one leg' },
    motion: 'feet',
  };
}
