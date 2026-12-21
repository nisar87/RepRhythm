/**
 * Half-kneeling single-arm cable shoulder press: far knee down, near foot forward, back to a low
 * pulley. Near hand holds the handle at the shoulder (cable running down and back to the pulley)
 * → pressed up and slightly forward to an almost straight arm overhead. Far hand rests on the hip.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const kneel = (nearArm: Pose['nearArm']): Pose => ({
  ...STANDING,
  anchor: { joint: 'farKnee', x: 0, y: 7.5 },
  torso: 0,
  nearLeg: { upper: 90, lower: 0, end: 90 },
  farLeg: { upper: 0, lower: -90, end: -65 },
  nearArm,
  farArm: { upper: -20, lower: 60 },
});

export default {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: kneel({ upper: 10, lower: 178, projected: true }),
  finish: kneel({ upper: 168, lower: 172 }),
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: -78, y: 0 }, height: 140 },
    { type: 'cable', attach: 'near_hand', anchor: { x: -66, y: 14 } },
  ],
  labels: { start: 'At shoulder', finish: 'Press up' },
  motionChecked: false,
  depth: 5,
  motion: 'hands',
} satisfies PoseSet;
