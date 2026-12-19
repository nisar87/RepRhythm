/** Pike push-up: inverted V on hands and toes, arms straight → elbows bent, top of the head lowered toward the floor, hips still high. */
import type { Limb2, Pose, PoseSet } from '@reprhythm/contracts';
import { SEGMENT } from '@reprhythm/contracts';
import { solvePose, type Vec } from '../src/kinematics.js';
import { limbAngleOf } from '../src/ik.js';

const r1 = (n: number) => Math.round(n * 10) / 10;

function twoBone(from: Vec, to: Vec, l1: number, l2: number, bendForward: boolean): { upper: number; lower: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.min(Math.max(Math.hypot(dx, dy), Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01);
  const base = limbAngleOf({ x: dx, y: dy });
  const a = (Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)) * 180) / Math.PI;
  const upper = bendForward ? base - a : base + a;
  const rad = (upper * Math.PI) / 180;
  const mid = { x: from.x + l1 * Math.sin(rad), y: from.y - l1 * Math.cos(rad) };
  return { upper: r1(upper), lower: r1(limbAngleOf({ x: to.x - mid.x, y: to.y - mid.y })) };
}

const WRIST = { x: 0, y: 5 };
const LEG = SEGMENT.thigh + SEGMENT.shin;
/** Feet on the balls, heels up. */
const footEnd = (legAngle: number) => legAngle + 85;

// Start: arms straight and in line with the torso, hips high, legs straight.
const T0 = 146;
const ARM0 = 180 - T0;
function startPose(legAngle: number): Pose {
  const leg: Limb2 = { upper: legAngle, lower: legAngle, end: footEnd(legAngle) };
  const arm: Limb2 = { upper: ARM0, lower: ARM0, end: 90 };
  return { anchor: { joint: 'nearWrist', ...WRIST }, torso: T0, head: T0 - 10, nearArm: arm, farArm: arm, nearLeg: leg, farLeg: leg };
}
let lo = -60;
let hi = 0;
for (let i = 0; i < 40; i++) {
  const mid = (lo + hi) / 2;
  // Toes drop as the legs swing toward vertical (0).
  if (solvePose(startPose(mid)).near.toe.y > 0) lo = mid;
  else hi = mid;
}
const start = startPose(r1((lo + hi) / 2));
const ANKLE = solvePose(start).near.ankle;
const FOOT_END = start.nearLeg.end ?? 90;

/** Lowered: shoulder at S, legs straight to the same ankle point (hips stay high), elbows bent back toward the feet. */
function lowered(S: Vec): Pose {
  // Hip = upper intersection of the circles (S, torso length) and (ANKLE, leg length).
  const d = Math.hypot(S.x - ANKLE.x, S.y - ANKLE.y);
  const a = (SEGMENT.torso ** 2 - LEG ** 2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, SEGMENT.torso ** 2 - a * a));
  const ux = (ANKLE.x - S.x) / d;
  const uy = (ANKLE.y - S.y) / d;
  const px = S.x + a * ux;
  const py = S.y + a * uy;
  const c1 = { x: px - h * uy, y: py + h * ux };
  const c2 = { x: px + h * uy, y: py - h * ux };
  const H = c1.y > c2.y ? c1 : c2;
  const torso = r1(Math.atan2(S.x - H.x, S.y - H.y) * (180 / Math.PI));
  const legAngle = r1(limbAngleOf({ x: ANKLE.x - H.x, y: ANKLE.y - H.y }));
  // Toes stay planted: keep the foot's world angle from the start frame.
  const leg: Limb2 = { upper: legAngle, lower: legAngle, end: FOOT_END };
  const arm: Limb2 = { ...twoBone(S, WRIST, SEGMENT.upperArm, SEGMENT.forearm, true), end: 90 };
  return { anchor: { joint: 'shoulder', ...S }, torso, head: torso - 10, nearArm: arm, farArm: arm, nearLeg: leg, farLeg: leg };
}

const finish = lowered({ x: -14, y: 37 });

export const pikePushUp: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mat', attach: 'fixed', at: { x: -40, y: 0 }, length: 140 }],
  motionChecked: false,
  labels: { start: 'Arms straight', finish: 'Lower head' },
  depth: 0,
  motion: 'auto',
};
export default pikePushUp;
