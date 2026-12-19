/**
 * EZ-bar preacher curl: seated at a preacher bench, backs of the upper arms flat on the angled pad, arms
 * nearly straight → bar curled up until the forearms are near vertical, upper arms still on the pad.
 * Approximation (no preacher-bench prop): the angled arm pad is drawn as a thick bar (a fixed
 * machine_handle from its top end to its bottom end) under the upper arms, on a narrow box pedestal,
 * with a backless machine seat.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const SEAT_TOP = 50;
const UPPER = 48; // upper-arm angle on the pad (down and forward)

const base: Pose = { ...SEATED, anchor: { joint: 'pelvis', x: 0, y: SEAT_TOP + 8 }, torso: 14, head: 16 };
const leg = reachLeg(base, 'near', { x: 34, y: 6 });
const seated: Pose = { ...base, nearLeg: leg, farLeg: leg };

const start: Pose = { ...seated, nearArm: { upper: UPPER, lower: UPPER + 16 }, farArm: { upper: UPPER, lower: UPPER + 16 } };
const finish: Pose = { ...seated, nearArm: { upper: UPPER, lower: 160 }, farArm: { upper: UPPER, lower: 160 } };

// Pad line: parallel to the upper arm, under its back surface (arm half-thickness + pad half-thickness).
const sk = solvePose(start);
const r = (UPPER * Math.PI) / 180;
const d = { x: Math.sin(r), y: -Math.cos(r) };
const n = { x: -Math.cos(r), y: -Math.sin(r) }; // toward the back of the upper arm
const padPoint = (from: { x: number; y: number }, along: number, off: number) => ({
  x: from.x + d.x * along + n.x * off,
  y: from.y + d.y * along + n.y * off,
});
// Two parallel strokes make the pad read as a thick cushion.
const padTop = padPoint(sk.shoulder, 6, 8.5);
const padLow = padPoint(sk.near.elbow, 7, 8.5);
const padTop2 = padPoint(sk.shoulder, 6, 12.5);
const padLow2 = padPoint(sk.near.elbow, 7, 12.5);

export const ezBarPreacherCurl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'machine_seat', attach: 'fixed', at: { x: 16, y: SEAT_TOP }, length: 40, angle: -1 },
    { type: 'box', attach: 'fixed', at: { x: padLow2.x - 4, y: padLow2.y - 2 }, length: 6 },
    { type: 'machine_handle', attach: 'fixed', at: padLow, anchor: padTop },
    { type: 'machine_handle', attach: 'fixed', at: padLow2, anchor: padTop2 },
    { type: 'ez_bar', attach: 'hands', size: 11 },
  ],
  motionChecked: false,
  labels: { start: 'Arms long', finish: 'Curl' },
  depth: 0,
  motion: 'hands',
};
export default ezBarPreacherCurl;
