/**
 * Machine lateral raise (front view): seated, arms by the sides against the pads, shoulders in line with the
 * pivots → arms raised out to the sides to shoulder height. The machine arms are drawn as levers from a pivot just
 * above each shoulder to a pad/handle at the elbow side of the forearm (no arm-pad prop exists).
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';

const SEAT_TOP = 84;
const PELVIS_Y = SEAT_TOP + 9;

const base: Pose = {
  ...SEATED,
  anchor: { joint: 'pelvis', x: 0, y: PELVIS_Y },
  // Front view cannot foreshorten the thighs (they point at the viewer), so the figure perches on a tall seat
  // with both legs hanging straight down and slightly apart, feet on the floor.
  nearLeg: { upper: 14, lower: 4, end: 90 },
  farLeg: { upper: 14, lower: 4, end: 90 },
};

export const machineLateralRaise: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start: { ...base, nearArm: { upper: 6, lower: 14 }, farArm: { upper: 6, lower: 14 } },
  finish: { ...base, nearArm: { upper: 86, lower: 94 }, farArm: { upper: 86, lower: 94 } },
  props: [
    { type: 'machine_seat', attach: 'fixed', at: { x: 32, y: SEAT_TOP }, length: 64, angle: -1 },
    // Machine arms: pivot in line with each shoulder, lever out to the hand.
    { type: 'machine_handle', attach: 'near_hand', anchor: { x: -17, y: PELVIS_Y + 58 } },
    { type: 'machine_handle', attach: 'far_hand', anchor: { x: 17, y: PELVIS_Y + 58 } },
  ],
  motionChecked: false,
  labels: { start: 'Arms down', finish: 'Raise' },
  depth: 0,
  motion: 'hands',
};
export default machineLateralRaise;
