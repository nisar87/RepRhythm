import { LYING_PRONE, type PoseSet } from '@reprhythm/contracts';
import { solvePose } from '../../src/kinematics.js';

export function proneCurl(kind: 'mini' | 'band' | 'cable'): PoseSet {
  const arm = { upper: -90, lower: -90 };
  const legs = { upper: -90, lower: -90, end: -39 };
  const start = { ...LYING_PRONE, anchor: { ...LYING_PRONE.anchor, y: 13 }, nearLeg: legs, farLeg: legs, nearArm: arm, farArm: arm };
  const support = solvePose(start).far.toe;
  const anchor = kind === 'mini' ? support : { x: -126, y: 8 };
  const fixture = kind === 'cable'
    ? { type: 'weight_stack', attach: 'fixed', at: { x: -141, y: 0 }, height: 110 } as const
    : { type: 'wall', attach: 'fixed', at: { x: -135, y: 0 } } as const;
  return {
    schemaVersion: 1, view: 'side', facing: 'right', ground: 'fixed', start,
    finish: { ...start, nearLeg: { upper: -90, lower: kind === 'mini' ? -132 : -167, end: kind === 'mini' ? -83 : -118 } },
    props: [
      { type: kind === 'cable' ? 'cable' : 'long_loop_band', attach: 'near_ankle', anchor },
      ...(kind === 'mini' ? [] : [fixture, { type: 'ankle_cuff', attach: 'near_ankle' } as const]),
    ],
    labels: { start: 'Legs long', finish: 'Curl one leg' },
    motionChecked: false, depth: 6, motion: 'feet',
  };
}
