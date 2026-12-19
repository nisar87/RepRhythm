/**
 * Seated hip adduction machine (front view): seated tall, hands on the side handles, thighs
 * pointing at the viewer (foreshortened), shins down; pads on the INSIDE of the knees;
 * legs spread wide → knees squeezed together.
 */
import type { Pose, PoseSet, Prop } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';
import { attachPoint } from '../src/props.js';

const PELVIS_Y = 60;
const SEAT_TOP = PELVIS_Y - 8;
const SHIN = 18; // same in both frames, so the knee pads (hung off the shins) stay beside the knees
const PAD_R = 4.5;

function build(thigh: number, foreshorten: number): Pose {
  const leg = { upper: thigh, lower: SHIN, foreshorten };
  return {
    ...STANDING,
    anchor: { joint: 'pelvis', x: 0, y: PELVIS_Y },
    torso: 0,
    nearArm: { upper: 36, lower: 24 },
    farArm: { upper: 36, lower: 24 },
    nearLeg: leg,
    farLeg: { ...leg },
  };
}

const start = build(58, 0.42);
const finish = build(20, 0.25);

/** Pad beside one knee (inward = +1 near / −1 far for adduction). Attached to that leg's ankle so it follows the knee. */
function kneePad(side: 'near' | 'far', outward: number): Prop {
  const sk = solvePose(start, { view: 'front' });
  const s = sk[side];
  const attach = side === 'near' ? 'near_ankle' : 'far_ankle';
  const base = attachPoint(sk, { type: 'machine_pad', attach });
  const d = { x: s.ankle.x - s.knee.x, y: s.ankle.y - s.knee.y };
  const l = Math.hypot(d.x, d.y);
  const front = { x: -d.y / l, y: d.x / l };
  const k = 6 + PAD_R + 0.5;
  const target = { x: s.knee.x + outward * (6 + PAD_R), y: s.knee.y };
  return { type: 'machine_pad', attach, size: PAD_R, at: { x: target.x - base.x - front.x * k, y: target.y - base.y - front.y * k } };
}

const grips = solvePose(start, { view: 'front' });

export const machineHipAdduction: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'machine_seat', attach: 'fixed', at: { x: 24, y: SEAT_TOP }, length: 48, angle: -1 },
    kneePad('near', 1),
    kneePad('far', -1),
    { type: 'machine_handle', attach: 'fixed', at: grips.near.grip },
    { type: 'machine_handle', attach: 'fixed', at: grips.far.grip },
  ],
  motionChecked: false,
  labels: { start: 'Legs wide', finish: 'Squeeze' },
  depth: 0,
  motion: 'none', // an arrow at the knees would hide the touching pads
};
export default machineHipAdduction;
