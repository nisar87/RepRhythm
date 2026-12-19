/**
 * Wide-grip lat pulldown: seated, thighs under the pad, arms straight overhead on a wide bar →
 * bar pulled to the top of the chest, elbows down and slightly back, chest lifted.
 * The wide bar is seen end-on, so it shows as the handle point at the end of the cable; the grip is
 * wide, so the top-frame arms are projected (elbows out to the sides).
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const SEAT_TOP = 50;
const PULLEY = { x: 10, y: 238 };

const base: Pose = { ...SEATED, anchor: { joint: 'pelvis', x: 0, y: SEAT_TOP + 8 } };
const leg = reachLeg(base, 'near', { x: 50, y: 6 });
const seated: Pose = { ...base, nearLeg: leg, farLeg: leg };

const top: Pose = { ...seated, torso: -10, head: -4 };
const reachUp = { upper: 166, lower: 172 };
const start: Pose = { ...top, nearArm: reachUp, farArm: reachUp };

const bottom: Pose = { ...seated, torso: -16, head: -2 };
const pull = reachArm(bottom, 'near', { x: 6, y: 103 });
const finish: Pose = { ...bottom, nearArm: pull, farArm: pull };

export const wideGripLatPulldown: PoseSet = {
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
export default wideGripLatPulldown;
