/**
 * One-arm dumbbell row: far knee and far hand on a flat bench, near foot on the floor, back flat and
 * level, near arm hanging with the dumbbell → dumbbell rowed up toward the hip, elbow pointing back
 * past the torso.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEGMENT, STANDING } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';
import { reachLeg } from '../src/ik.js';

const BENCH_TOP = 42;
const KNEE = { x: 0, y: BENCH_TOP + 6 };

const base: Pose = {
  ...STANDING,
  anchor: { joint: 'farKnee', ...KNEE },
  torso: 80,
  head: 72,
  // Kneeling leg: thigh straight down to the bench, shin flat along it.
  farLeg: { upper: 0, lower: -90, end: -75 },
  nearLeg: { upper: 0, lower: 0, end: 90 },
};
const standLeg = reachLeg(base, 'near', { x: 10, y: 6 });
const placed0: Pose = { ...base, nearLeg: standLeg };

// Far (support) hand flat on the bench just ahead of the shoulder: solve the arm for the WRIST point.
const sk = solvePose(placed0);
const wrist = { x: sk.shoulder.x + 4, y: BENCH_TOP + 4.5 };
const dx = wrist.x - sk.shoulder.x;
const dy = wrist.y - sk.shoulder.y;
const d = Math.min(Math.hypot(dx, dy), SEGMENT.upperArm + SEGMENT.forearm - 0.01);
const toDeg = 180 / Math.PI;
const baseAng = Math.atan2(dx, -dy) * toDeg;
const alpha = Math.acos((SEGMENT.upperArm ** 2 + d * d - SEGMENT.forearm ** 2) / (2 * SEGMENT.upperArm * d)) * toDeg;
const upper = baseAng - alpha;
const elbow = { x: sk.shoulder.x + SEGMENT.upperArm * Math.sin(upper / toDeg), y: sk.shoulder.y - SEGMENT.upperArm * Math.cos(upper / toDeg) };
const lower = Math.atan2(wrist.x - elbow.x, -(wrist.y - elbow.y)) * toDeg;
const support = { upper: Math.round(upper), lower: Math.round(lower), end: 90 };
const placed: Pose = { ...placed0, farArm: support };

const start: Pose = { ...placed, nearArm: { upper: 0, lower: 0 } };
const finish: Pose = { ...placed, nearArm: { upper: -120, lower: -10 } };

export const oneArmDumbbellRow: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'flat_bench', attach: 'fixed', at: { x: 8, y: BENCH_TOP }, length: 112 },
    { type: 'dumbbell', attach: 'near_hand' },
  ],
  motionChecked: false,
  labels: { start: 'Arm long', finish: 'Row' },
  depth: 6,
  motion: 'hands',
};
export default oneArmDumbbellRow;
