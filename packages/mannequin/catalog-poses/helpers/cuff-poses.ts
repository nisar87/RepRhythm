import { SEATED, STANDING, type Pose, type PoseSet } from '@reprhythm/contracts';
import { reachArm } from '../../src/ik.js';
import type { Vec } from '../../src/kinematics.js';

type Props = PoseSet['props'];
type Side = 'near' | 'far';
type Resistance = 'band' | 'cable';

function resistanceProps(kind: Resistance, side: Side, anchor: Vec): Props {
  const attach = side === 'near' ? 'near_ankle' : 'far_ankle';
  return [
    kind === 'band'
      ? { type: 'wall', attach: 'fixed', at: { x: anchor.x, y: 0 } }
      : { type: 'weight_stack', attach: 'fixed', at: { x: anchor.x + (anchor.x < 0 ? -14 : 14), y: 0 }, height: 128 },
    { type: kind === 'band' ? 'long_loop_band' : 'cable', attach, anchor },
    { type: 'ankle_cuff', attach },
  ];
}

const fixed = { schemaVersion: 1, facing: 'right', ground: 'fixed', motionChecked: false, depth: 0, motion: 'feet' } as const;

export function hipPose(kind: Resistance, direction: 'away' | 'across'): PoseSet {
  const across = direction === 'across';
  const chair: Props[number] = { type: 'chair', attach: 'fixed', at: { x: across ? -14 : 69, y: 49 } };
  const base: Pose = across
    ? { ...STANDING, anchor: { joint: 'nearHeel', x: 0, y: 0 }, nearArm: { upper: 48, lower: 18 } }
    : { ...STANDING, anchor: { joint: 'farHeel', x: 0, y: 0 }, farArm: { upper: 48, lower: 20 } };
  return {
    ...fixed, view: 'front',
    start: across ? { ...base, farLeg: { upper: 28, lower: 28 } } : { ...base, nearLeg: { upper: 3, lower: 3 } },
    finish: across ? { ...base, farLeg: { upper: -20, lower: -20 } } : { ...base, nearLeg: { upper: 33, lower: 33 } },
    props: [chair, ...resistanceProps(kind, across ? 'far' : 'near', { x: 107, y: 11 })],
    labels: across ? { start: 'Leg out', finish: 'Draw in' } : { start: 'Legs together', finish: 'Lift out' },
  };
}

export function kneeExtension(kind: Resistance): PoseSet {
  const start: Pose = { ...SEATED, nearArm: { upper: 8, lower: 65 }, farArm: { upper: 8, lower: 65 } };
  return {
    ...fixed, view: 'side', depth: 6,
    start,
    finish: { ...start, nearLeg: { upper: 90, lower: 83, end: 145 } },
    props: [
      { type: 'chair', attach: 'fixed', at: { x: 2, y: 42 } },
      ...resistanceProps(kind, 'near', { x: -70, y: 10 }),
    ],
    labels: { start: 'Knee bent', finish: 'Straighten' },
  };
}

export function legCurl(kind: Resistance): PoseSet {
  const base: Pose = { ...STANDING, anchor: { joint: 'farHeel', x: 0, y: 0 }, torso: 8 };
  const arm = reachArm(base, 'far', { x: 48, y: 98 });
  const start: Pose = { ...base, farArm: arm, nearLeg: { upper: -5, lower: -10, end: 85 } };
  return {
    ...fixed, view: 'side', depth: 7,
    start,
    finish: { ...start, nearLeg: { upper: -5, lower: -74, end: 9 } },
    props: [
      { type: 'chair', attach: 'fixed', at: { x: 72, y: 56 } },
      ...resistanceProps(kind, 'near', { x: 123, y: 12 }),
    ],
    labels: { start: 'Leg long', finish: 'Curl heel back' },
  };
}
