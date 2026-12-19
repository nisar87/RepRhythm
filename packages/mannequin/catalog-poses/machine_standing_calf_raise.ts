/** Standing calf raise machine: shoulders under the pads, balls of the feet on the step edge, knees straight; heels dropped below the step → up on the toes. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';
import { attachPoint } from '../src/props.js';

const STEP_TOP = 14;
const TOE = { x: 0, y: STEP_TOP };
const PAD_R = 5.5;

function build(foot: number): Pose {
  const p: Pose = {
    ...STANDING,
    anchor: { joint: 'nearToe', ...TOE },
    torso: 0,
    head: 2,
    nearLeg: { upper: 0, lower: -1, end: foot },
    farLeg: { upper: 0, lower: -1, end: foot },
  };
  // Hands on the shoulder-pad handles, just in front of the shoulders.
  const sh = solvePose(p).shoulder;
  const arm = reachArm(p, 'near', { x: sh.x + 16, y: sh.y + 2 });
  return { ...p, nearArm: arm, farArm: arm };
}

const start = build(118);
const finish = build(52);

// Shoulder-pad roller on top of the shoulders. The renderer pushes machine_pad off the forearm
// line, so work out the offset that lands it there (same in both frames: only height changes).
const shoulderPad = (() => {
  const sk = solvePose(start);
  const base = attachPoint(sk, { type: 'machine_pad', attach: 'upper_back' });
  const d = { x: sk.near.wrist.x - sk.near.elbow.x, y: sk.near.wrist.y - sk.near.elbow.y };
  const l = Math.hypot(d.x, d.y);
  const front = { x: -d.y / l, y: d.x / l };
  const k = 4.5 + PAD_R + 0.5;
  const target = { x: sk.shoulder.x - 3, y: sk.shoulder.y + 4 };
  return { x: target.x - base.x - front.x * k, y: target.y - base.y - front.y * k };
})();

export const standingCalfRaise: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: -48, y: 0 }, height: 175 },
    { type: 'box', attach: 'fixed', at: { x: TOE.x + 2, y: STEP_TOP }, length: 22 },
    { type: 'machine_pad', attach: 'upper_back', at: shoulderPad, size: PAD_R, anchor: { x: -48, y: 169 } },
  ],
  motionChecked: false,
  labels: { start: 'Heels down', finish: 'Rise' },
  depth: 4,
  motion: 'feet',
};
export default standingCalfRaise;
