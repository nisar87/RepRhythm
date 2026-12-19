/** Machine ab crunch: seated upright, hands on the handles by the chest pads → torso curled forward, pads pushed down, hips on the seat. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const SEAT_TOP = 50;
const pelvisY = SEAT_TOP + 8;
const PIVOT = { x: 6, y: pelvisY + 16 };

function build(torso: number, head: number): Pose {
  const p: Pose = {
    ...SEATED,
    anchor: { joint: 'pelvis', x: 0, y: pelvisY },
    torso,
    head,
    nearLeg: { upper: 88, lower: -8, end: 82 },
    farLeg: { upper: 88, lower: -8, end: 82 },
  };
  const sk = solvePose(p);
  const t = (torso * Math.PI) / 180;
  // Handles sit just in front of the upper chest.
  const target = { x: sk.shoulder.x + Math.cos(t) * 16 - Math.sin(t) * 6, y: sk.shoulder.y - Math.sin(t) * 16 - Math.cos(t) * 6 };
  const arm = reachArm(p, 'near', target);
  return { ...p, nearArm: arm, farArm: arm };
}

export const machineAbCrunch: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(-4, 0),
  finish: build(46, 70),
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: -62, y: 0 }, height: 130 },
    { type: 'machine_seat', attach: 'fixed', at: { x: 30, y: SEAT_TOP }, length: 40, angle: 6 },
    { type: 'machine_pad', attach: 'chest', anchor: PIVOT },
    { type: 'machine_handle', attach: 'hands' },
  ],
  motionChecked: false,
  labels: { start: 'Sit tall', finish: 'Crunch' },
  depth: 0,
  motion: 'auto',
};
export default machineAbCrunch;
