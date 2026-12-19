/**
 * 45° back extension. There is no back-extension-bench prop: it is approximated with two fixed roller pads on
 * posts — a hip pad under the front of the upper thighs and an ankle pad over the back of the lower calves
 * (heels hooked). Body in one straight line at 45°, arms crossed on the chest → hinged at the hips over the pad,
 * torso hanging close to vertical, back flat.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';
import { reachArm } from '../src/ik.js';

const LINE = 45;
const PELVIS = { x: 0, y: 92 };

/** Arms folded across the chest: hands held against the upper chest, elbows down along the torso. */
function crossedArms(p: Pose) {
  const sk = solvePose(p);
  const r = (p.torso * Math.PI) / 180;
  const up = { x: Math.sin(r), y: Math.cos(r) };
  const fwd = { x: Math.cos(r), y: -Math.sin(r) };
  return reachArm(p, 'near', { x: sk.shoulder.x - up.x * 13 + fwd.x * 16, y: sk.shoulder.y - up.y * 13 + fwd.y * 16 });
}

function build(torso: number): Pose {
  const leg = { upper: -LINE, lower: -LINE - 2, end: 90 - LINE };
  const p: Pose = {
    anchor: { joint: 'pelvis', ...PELVIS },
    torso,
    head: torso,
    nearArm: { upper: 0, lower: 0 },
    farArm: { upper: 0, lower: 0 },
    nearLeg: leg,
    farLeg: { ...leg },
  };
  const arm = crossedArms(p);
  return { ...p, nearArm: arm, farArm: { ...arm } };
}

const start = build(LINE);
const finish = build(158);

// Pad positions from the (shared) leg line.
const sk = solvePose(start);
const r = (LINE * Math.PI) / 180;
const legDir = { x: -Math.sin(r), y: -Math.cos(r) }; // hip → feet
const below = { x: Math.cos(r), y: -Math.sin(r) }; // front of the legs (toward the floor)
const along = (k: number) => ({ x: sk.pelvis.x + legDir.x * k, y: sk.pelvis.y + legDir.y * k });
const off = (p: { x: number; y: number }, d: number) => ({ x: Math.round(p.x + below.x * d), y: Math.round(p.y + below.y * d) });
const HIP_PAD = off(along(12), 7.5 + 9);
const ANKLE_PAD = off({ x: sk.near.ankle.x - legDir.x * 6, y: sk.near.ankle.y - legDir.y * 6 }, -(6 + 7));

export const backExtension: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'machine_pad', attach: 'fixed', at: HIP_PAD, size: 9, anchor: { x: HIP_PAD.x - 6, y: 0 } },
    { type: 'machine_pad', attach: 'fixed', at: ANKLE_PAD, size: 6.5, anchor: { x: ANKLE_PAD.x + 4, y: 0 } },
  ],
  motionChecked: false,
  labels: { start: 'Straight line', finish: 'Hinge down' },
  depth: 0,
  motion: 'auto',
};
export default backExtension;
