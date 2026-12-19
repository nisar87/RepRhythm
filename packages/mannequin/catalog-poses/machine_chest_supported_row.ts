/**
 * Machine chest-supported row: seated, chest on the pad, arms straight forward on the handles →
 * handles pulled back to the sides of the torso, elbows behind the body, chest still on the pad.
 * Approximation: the chest pad is a fixed roller pad; the handles ride on a lever from a pivot
 * in front of the machine.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const SEAT_TOP = 50;
const PIVOT = { x: 96, y: 160 };

const base: Pose = { ...SEATED, anchor: { joint: 'pelvis', x: 0, y: SEAT_TOP + 8 }, torso: 16, head: 10 };
const leg = reachLeg(base, 'near', { x: 40, y: 6 });
const seated: Pose = { ...base, nearLeg: leg, farLeg: leg };

const reach = { upper: 94, lower: 97 };
const row = reachArm(seated, 'near', { x: 21, y: 80 });

const start: Pose = { ...seated, nearArm: reach, farArm: reach };
const finish: Pose = { ...seated, nearArm: row, farArm: row };

export const chestSupportedRow: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'machine_seat', attach: 'fixed', at: { x: 16, y: SEAT_TOP }, length: 40, angle: -1 },
    { type: 'machine_pad', attach: 'fixed', at: { x: 31, y: 95 }, size: 7.5 },
    { type: 'machine_handle', attach: 'hands', anchor: PIVOT },
  ],
  motionChecked: false,
  labels: { start: 'Arms long', finish: 'Row' },
  depth: 0,
  motion: 'hands',
};
export default chestSupportedRow;
