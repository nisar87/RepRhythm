/**
 * Machine hack squat: back on the angled pad, shoulders under the shoulder pads, hands on the
 * pad handles, feet on the platform; legs nearly straight → thighs about parallel.
 * The sliding back pad is drawn as a fixed inclined backrest (machine_seat with a tiny seat)
 * the back slides along, plus a roller on top of the shoulders for the shoulder pads.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';
import { attachPoint } from '../src/props.js';

const LEAN = -38; // back pad angle from vertical (leaning back)
const ALONG = { x: Math.sin((LEAN * Math.PI) / 180), y: Math.cos((LEAN * Math.PI) / 180) }; // hip → shoulder
const ANKLE = { x: 22, y: 6 };
const TOP_PELVIS = { x: -10, y: 85 };

function build(drop: number): Pose {
  const pelvis = { x: TOP_PELVIS.x - ALONG.x * drop, y: TOP_PELVIS.y - ALONG.y * drop };
  const p: Pose = { ...STANDING, anchor: { joint: 'pelvis', ...pelvis }, torso: LEAN, head: LEAN + 18 };
  const leg = reachLeg(p, 'near', ANKLE, 90);
  const withLegs: Pose = { ...p, nearLeg: leg, farLeg: leg };
  // Hands on the handles at the front of the shoulder pads.
  const sk = solvePose(withLegs);
  const fwd = { x: Math.cos((LEAN * Math.PI) / 180), y: -Math.sin((LEAN * Math.PI) / 180) };
  const handle = { x: sk.shoulder.x + fwd.x * 14 + ALONG.x * 4, y: sk.shoulder.y + fwd.y * 14 + ALONG.y * 4 };
  const arm = reachArm(withLegs, 'near', handle);
  return { ...withLegs, nearArm: arm, farArm: arm };
}

const start = build(0);
const finish = build(31);

// Shoulder-pad roller: sits on top of the shoulder. The renderer pushes machine_pad off the
// forearm line, so work out the offset that lands it on the shoulder (same in both frames,
// since the torso and arms keep their angles).
const BACK = { x: -Math.cos((LEAN * Math.PI) / 180), y: Math.sin((LEAN * Math.PI) / 180) };
const PAD_R = 6.5;
const shoulderPad = (() => {
  const sk = solvePose(start);
  const base = attachPoint(sk, { type: 'machine_pad', attach: 'upper_back' });
  const d = { x: sk.near.wrist.x - sk.near.elbow.x, y: sk.near.wrist.y - sk.near.elbow.y };
  const l = Math.hypot(d.x, d.y);
  const front = { x: -d.y / l, y: d.x / l };
  const k = 4.5 + PAD_R + 0.5;
  const fwd = { x: -BACK.x, y: -BACK.y };
  const target = { x: sk.shoulder.x + ALONG.x * 6 + fwd.x * 4, y: sk.shoulder.y + ALONG.y * 6 + fwd.y * 4 };
  return { x: target.x - base.x - front.x * k, y: target.y - base.y - front.y * k };
})();

// Back pad: line parallel to the torso, one torso half-thickness + pad behind it, starting
// level with the bottom-frame hips.
const lowPelvis = solvePose(finish).pelvis;
const PAD_BASE = { x: lowPelvis.x + BACK.x * 16 - ALONG.x * 4, y: lowPelvis.y + BACK.y * 16 - ALONG.y * 4 };
// machine_seat draws its backrest from (at.x − length − 4.5, at.y + 2).
const SEAT_AT = { x: PAD_BASE.x + 1 + 4.5, y: PAD_BASE.y - 2 };

export const machineHackSquat: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'machine_seat', attach: 'fixed', at: SEAT_AT, length: 1, angle: -LEAN },
    { type: 'machine_pad', attach: 'upper_back', at: shoulderPad, size: PAD_R },
  ],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Squat' },
  depth: 5,
  motion: 'hips',
};
export default machineHackSquat;
