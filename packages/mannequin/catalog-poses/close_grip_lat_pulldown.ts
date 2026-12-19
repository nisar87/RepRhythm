/**
 * Close-grip (neutral V-handle) lat pulldown: seated, thighs locked under the pad, arms straight
 * overhead → handle pulled to the upper chest, elbows tucked beside the ribs, chest lifted.
 * The V-handle shows as the handle point at the end of the cable.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const SEAT_TOP = 50;
const PULLEY = { x: 10, y: 238 };

const base: Pose = { ...SEATED, anchor: { joint: 'pelvis', x: 0, y: SEAT_TOP + 8 } };
const leg = reachLeg(base, 'near', { x: 50, y: 6 });
const seated: Pose = { ...base, nearLeg: leg, farLeg: leg };

const top: Pose = { ...seated, torso: -12, head: -6 };
const reachUp = { upper: 164, lower: 170 };
const start: Pose = { ...top, nearArm: reachUp, farArm: reachUp };

const bottom: Pose = { ...seated, torso: -18, head: -4 };
const pull = reachArm(bottom, 'near', { x: 8, y: 101 });
const finish: Pose = { ...bottom, nearArm: pull, farArm: pull };

export const closeGripLatPulldown: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: 82, y: 0 }, height: 200 },
    { type: 'cable', attach: 'fixed', at: PULLEY, anchor: { x: 82, y: 194 } },
    { type: 'machine_seat', attach: 'fixed', at: { x: 18, y: SEAT_TOP }, length: 40, angle: -1 },
    { type: 'machine_pad', attach: 'knees', anchor: { x: 68, y: 72 } },
    { type: 'cable', attach: 'hands', anchor: PULLEY },
  ],
  motionChecked: false,
  labels: { start: 'Arms up', finish: 'Pull down' },
  depth: 0,
  motion: 'hands',
};
export default closeGripLatPulldown;
