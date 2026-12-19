/** Cable crunch: kneeling below a high pulley, rope ends beside the head → spine curled down, elbows toward the thighs, hips still over the knees. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HANDS_AND_KNEES } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const KNEE = { x: 0, y: 7.5 };
const STACK_X = 74;
const STACK_H = 200;
const PULLEY = { x: STACK_X, y: STACK_H - 6 };
const kneel = { upper: 0, lower: -90, end: -60 };

/** Hands stay beside the head (rope ends at the ears), offset along the torso/head line. */
function build(torso: number, head: number, along: number, out: number): Pose {
  const p: Pose = {
    ...HANDS_AND_KNEES,
    anchor: { joint: 'nearKnee', ...KNEE },
    torso,
    head,
    nearLeg: kneel,
    farLeg: kneel,
  };
  const sk = solvePose(p);
  const t = (torso * Math.PI) / 180;
  const up = { x: Math.sin(t), y: Math.cos(t) };
  const fwd = { x: Math.cos(t), y: -Math.sin(t) };
  const target = { x: sk.shoulder.x + up.x * along + fwd.x * out, y: sk.shoulder.y + up.y * along + fwd.y * out };
  const arm = reachArm(p, 'near', target);
  return { ...p, nearArm: arm, farArm: arm };
}

export const cableCrunch: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(6, 8, 14, 9),
  finish: build(58, 82, 10, 12),
  props: [
    { type: 'mat', attach: 'fixed', at: { x: 0, y: 0 }, length: 90 },
    { type: 'weight_stack', attach: 'fixed', at: { x: STACK_X, y: 0 }, height: STACK_H },
    { type: 'cable', attach: 'hands', anchor: PULLEY },
  ],
  motionChecked: false,
  labels: { start: 'Kneel tall', finish: 'Crunch' },
  depth: 4,
  motion: 'hands',
};
export default cableCrunch;
