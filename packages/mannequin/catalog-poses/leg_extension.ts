/** Seated leg extension machine: knees bent ~90° → legs straight, shin pad on the lower shins. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';

const SEAT_TOP = 50;
const pelvisY = SEAT_TOP + 8;
const knee = { x: 44, y: pelvisY };
const handle = { x: 10, y: SEAT_TOP + 2 };

const base: Pose = {
  ...SEATED,
  anchor: { joint: 'pelvis', x: 0, y: pelvisY },
  torso: -12,
  head: -4,
};
const arm = reachArm(base, 'near', handle);

const start: Pose = {
  ...base,
  nearArm: arm,
  farArm: arm,
  nearLeg: { upper: 90, lower: -5, end: 80 },
  farLeg: { upper: 90, lower: -5, end: 80 },
};
const finish: Pose = {
  ...start,
  nearLeg: { upper: 92, lower: 88, end: 160 },
  farLeg: { upper: 92, lower: 88, end: 160 },
};

export const legExtension: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: -55, y: 0 }, height: 130 },
    { type: 'machine_seat', attach: 'fixed', at: { x: 38, y: SEAT_TOP }, length: 46, angle: 12 },
    { type: 'machine_pad', attach: 'ankles', anchor: knee },
    { type: 'machine_handle', attach: 'fixed', at: handle },
  ],
  motionChecked: false,
  labels: { start: 'Knees bent', finish: 'Straighten' },
  depth: 0,
  motion: 'auto',
};
export default legExtension;
