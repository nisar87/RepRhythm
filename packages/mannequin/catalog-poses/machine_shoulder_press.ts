/** Seated machine shoulder press: back on the pad, handles at shoulder height with elbows below → pressed overhead, arms almost straight. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const SEAT_TOP = 48;
const PELVIS = { x: 0, y: SEAT_TOP + 8 };
const PIVOT = { x: -60, y: 150 }; // lever arms pivot behind the backrest

const base: Pose = { ...SEATED, anchor: { joint: 'pelvis', ...PELVIS }, torso: -8, head: -3 };
const leg = reachLeg(base, 'near', { x: 52, y: 6 });
const seated: Pose = { ...base, nearLeg: leg, farLeg: leg };

const build = (upper: number, lower: number, projected = false): Pose => ({ ...seated, nearArm: { upper, lower, projected }, farArm: { upper, lower, projected } });

export const machineShoulderPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(10, 180, true), // arms out to the sides: projected side view
  finish: build(168, 176),
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: -60, y: 0 }, height: 156 },
    { type: 'machine_seat', attach: 'fixed', at: { x: 30, y: SEAT_TOP }, length: 42, angle: 8 },
    { type: 'machine_handle', attach: 'hands', anchor: PIVOT },
  ],
  motionChecked: false,
  labels: { start: 'Shoulders', finish: 'Press' },
  depth: 6,
  motion: 'hands',
};
export default machineShoulderPress;
