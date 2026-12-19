/** Seated machine chest press: back on the pad, handles beside the mid-chest with elbows behind the body line → arms pressed forward almost straight at chest height. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const SEAT_TOP = 48;
const PELVIS = { x: 0, y: SEAT_TOP + 8 };
const HANDLE_Y = PELVIS.y + 40; // mid-chest height
const PIVOT = { x: 18, y: 190 }; // lever arms hang from a pivot above the seat

const base: Pose = { ...SEATED, anchor: { joint: 'pelvis', ...PELVIS }, torso: -10, head: -4 };
const leg = reachLeg(base, 'near', { x: 52, y: 6 });
const seated: Pose = { ...base, nearLeg: leg, farLeg: leg };

function build(gripX: number): Pose {
  const arm = reachArm(seated, 'near', { x: gripX, y: HANDLE_Y });
  return { ...seated, nearArm: arm, farArm: arm };
}

export const machineChestPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(8),
  finish: build(52),
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: -55, y: 0 }, height: 130 },
    { type: 'machine_seat', attach: 'fixed', at: { x: 30, y: SEAT_TOP }, length: 42, angle: 10 },
    { type: 'machine_handle', attach: 'hands', anchor: PIVOT },
  ],
  motionChecked: false,
  labels: { start: 'Handles in', finish: 'Press' },
  depth: 6,
  motion: 'hands',
};
export default machineChestPress;
