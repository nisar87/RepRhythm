/** Seated machine incline press: back on the pad, handles beside the upper chest → pressed up and forward, almost straight, above upper-chest height. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const SEAT_TOP = 48;
const PELVIS = { x: 0, y: SEAT_TOP + 8 };
const PIVOT = { x: -2, y: 200 }; // lever arms swing from a pivot above and behind the head

const base: Pose = { ...SEATED, anchor: { joint: 'pelvis', ...PELVIS }, torso: -18, head: -8 };
const leg = reachLeg(base, 'near', { x: 52, y: 6 });
const seated: Pose = { ...base, nearLeg: leg, farLeg: leg };

function build(grip: { x: number; y: number }): Pose {
  const arm = reachArm(seated, 'near', grip);
  return { ...seated, nearArm: arm, farArm: arm };
}

export const machineInclinePress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build({ x: -4, y: PELVIS.y + 50 }),
  finish: build({ x: 26, y: PELVIS.y + 93 }),
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: -60, y: 0 }, height: 130 },
    { type: 'machine_seat', attach: 'fixed', at: { x: 30, y: SEAT_TOP }, length: 42, angle: 18 },
    { type: 'machine_handle', attach: 'hands', anchor: PIVOT },
  ],
  motionChecked: false,
  labels: { start: 'Handles in', finish: 'Press' },
  depth: 6,
  motion: 'hands',
};
export default machineInclinePress;
