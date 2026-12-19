/**
 * Seated cable row: sitting tall on the low bench, feet on the foot platform, knees soft, arms straight
 * forward on a V-handle → handle pulled to the stomach, elbows behind the torso, torso still upright.
 * Approximation: the foot platform is drawn as a narrow box.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const SEAT_TOP = 40;
const PULLEY = { x: 104, y: 46 };

const base: Pose = { ...SEATED, anchor: { joint: 'pelvis', x: 0, y: SEAT_TOP + 8 }, torso: 0, head: 2 };
const leg = reachLeg(base, 'near', { x: 84, y: 34 }, 172);
const seated: Pose = { ...base, nearLeg: leg, farLeg: { ...leg } };

const reach = reachArm(seated, 'near', { x: 62, y: 86 });
const row = reachArm(seated, 'near', { x: 16, y: 74 });

const start: Pose = { ...seated, nearArm: reach, farArm: reach };
const finish: Pose = { ...seated, nearArm: row, farArm: row };

export const seatedCableRow: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: 126, y: 0 }, height: 120 },
    { type: 'machine_seat', attach: 'fixed', at: { x: 24, y: SEAT_TOP }, length: 52, angle: -1 },
    { type: 'box', attach: 'fixed', at: { x: 96, y: 50 }, length: 8 },
    { type: 'cable', attach: 'hands', anchor: PULLEY },
  ],
  motionChecked: false,
  labels: { start: 'Arms long', finish: 'Row' },
  depth: 0,
  motion: 'hands',
};
export default seatedCableRow;
