/**
 * Machine glute kickback (standing kickback machine): torso supported on the chest pad, hands on
 * the handles, standing on the far leg; working (near) leg from knee bent under the hip → pushed
 * back to full hip extension. The kick pad sits at the working foot (near_foot) on a lever arm
 * from a pivot low behind the standing leg; chest pad, handles and stack show the machine.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const TORSO = 50;
const HANDLE = { x: 64, y: 98 };

function build(nearLeg: Pose['nearLeg']): Pose {
  const p: Pose = {
    ...STANDING,
    anchor: { joint: 'farHeel', x: 0, y: 0 },
    torso: TORSO,
    head: 40,
    farLeg: { upper: 10, lower: 0, end: 90 },
    nearLeg,
  };
  const arm = reachArm(p, 'near', HANDLE);
  return { ...p, nearArm: arm, farArm: arm };
}

const start = build({ upper: 62, lower: -12, end: 78 });
const finish = build({ upper: -52, lower: -64, end: 20 });

// Chest pad just below the chest, on the front of the torso.
const sk = solvePose(start);
const fwd = { x: Math.cos((TORSO * Math.PI) / 180), y: -Math.sin((TORSO * Math.PI) / 180) };
const along = { x: Math.sin((TORSO * Math.PI) / 180), y: Math.cos((TORSO * Math.PI) / 180) };
const CHEST_PAD = {
  x: sk.pelvis.x + along.x * 32 + fwd.x * 20,
  y: sk.pelvis.y + along.y * 32 + fwd.y * 20,
};

export const machineGluteKickback: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: 92, y: 0 }, height: 140 },
    { type: 'machine_pad', attach: 'fixed', at: CHEST_PAD, size: 9 },
    { type: 'machine_handle', attach: 'fixed', at: HANDLE },
    { type: 'machine_pad', attach: 'near_foot', size: 6.5, anchor: { x: -38, y: 9 } }, // pivot equidistant from both pad positions
  ],
  motionChecked: false,
  labels: { start: 'Knee in', finish: 'Push back' },
  depth: 6,
  motion: 'feet',
};
export default machineGluteKickback;
