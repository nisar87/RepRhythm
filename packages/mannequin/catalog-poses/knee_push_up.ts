/**
 * Knee push-up: kneeling plank on straight arms, body straight from knees to head,
 * shins resting on the mat → chest lowered just above the floor. Same hand placement
 * rule as push_up.ts, pivoting on the knees instead of the toes.
 */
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

/** Knee pinned on the mat (shin half-thickness above the floor). */
const KNEE = { x: 0, y: 6 };
/** Straight body from the knees at torso angle `t`; shins flat on the mat behind, tops of the feet down. */
function body(t: number): Pose {
  const leg: Limb2 = { upper: -t, lower: -90, end: -75 };
  return {
    anchor: { joint: 'nearKnee', ...KNEE },
    torso: t,
    head: t + 4,
    nearArm: { upper: 0, lower: 0 },
    farArm: { upper: 0, lower: 0 },
    nearLeg: leg,
    farLeg: leg,
  };
}

function tiltFor(y: number): number {
  let lo = 0;
  let hi = 89;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (solvePose(body(mid)).shoulder.y > y) lo = mid;
    else hi = mid;
  }
  return r1((lo + hi) / 2);
}

const TOP = 61.8;
const BOTTOM = 27;
const sx = (y: number) => solvePose(body(tiltFor(y))).shoulder.x;
const WRIST = { x: r1(sx(TOP) * 0.2 + sx(BOTTOM) * 0.8), y: 5 };

function plank(y: number): Pose {
  const p = body(tiltFor(y));
  const arm: Limb2 = { ...twoBone(solvePose(p).shoulder, WRIST, SEGMENT.upperArm, SEGMENT.forearm, true), end: 90 };
  return { ...p, nearArm: arm, farArm: arm };
}

export const kneePushUp: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: plank(TOP),
  finish: plank(BOTTOM),
  props: [{ type: 'mat', attach: 'fixed', at: { x: 20, y: 0 }, length: 160 }],
  motionChecked: false,
  labels: { start: 'Arms straight', finish: 'Lower' },
  depth: 0,
  motion: 'auto',
};
export default kneePushUp;
