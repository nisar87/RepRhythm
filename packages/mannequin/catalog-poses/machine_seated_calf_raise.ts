/** Seated calf raise machine: knees bent ~90° under the thigh pad, balls of the feet on the platform edge; heels dropped below the platform → raised high on the balls of the feet, pad lifted. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';
import { attachPoint } from '../src/props.js';

const SEAT_TOP = 52;
const PELVIS = { x: 0, y: SEAT_TOP + 8 };
const STEP_TOP = 12;
const TOE = { x: 54, y: STEP_TOP };
const PAD = { type: 'machine_pad', attach: 'knees', size: 7.5 } as const;

const rad = (d: number) => (d * Math.PI) / 180;
const limbDir = (d: number) => ({ x: Math.sin(rad(d)), y: -Math.cos(rad(d)) });

function build(foot: number): Pose {
  // Toes stay on the step edge: work back from the toe to the ankle for this foot angle.
  const fd = limbDir(foot);
  const fu = limbDir(foot + 90);
  const ankle = { x: TOE.x - 19 * fd.x + 6 * fu.x, y: TOE.y - 19 * fd.y + 6 * fu.y };
  const p: Pose = { ...SEATED, anchor: { joint: 'pelvis', ...PELVIS }, torso: 2, head: 4 };
  const leg = reachLeg(p, 'near', ankle, foot);
  const withLegs: Pose = { ...p, nearLeg: leg, farLeg: { ...leg } };
  // Hands on top of the thigh pad.
  const sk = solvePose(withLegs);
  const pad = attachPoint(sk, PAD);
  const arm = reachArm(withLegs, 'near', { x: pad.x - 4, y: pad.y + 12 }, 'natural', true);
  return { ...withLegs, nearArm: arm, farArm: arm };
}

export const seatedCalfRaise: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(112),
  finish: build(58),
  props: [
    { type: 'machine_seat', attach: 'fixed', at: { x: 14, y: SEAT_TOP }, length: 34, angle: -1 },
    { type: 'box', attach: 'fixed', at: { x: TOE.x + 4, y: STEP_TOP }, length: 22 },
    { ...PAD },
  ],
  motionChecked: false,
  labels: { start: 'Heels down', finish: 'Rise' },
  depth: 4,
  motion: 'knees',
};
export default seatedCalfRaise;
