/** Long-band push-up: long loop band across the upper back, ends pinned under the hands; high plank → chest lowered. */
import type { Limb2, Pose, PoseSet } from '@reprhythm/contracts';
import { SEGMENT } from '@reprhythm/contracts';
import { solvePose, type Vec } from '../src/kinematics.js';
import { limbAngleOf } from '../src/ik.js';

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Two-bone IK from `from` to `to`; `bendForward` = middle joint bends toward the facing direction's opposite side (elbow back). */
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

const TOE = { x: 0, y: 0 };
/** Straight body from toes (pinned) at torso angle `t`, arms not set yet. */
function body(t: number): Pose {
  const leg: Limb2 = { upper: -t, lower: -t, end: -t + 115 };
  const p: Pose = {
    anchor: { joint: 'nearToe', ...TOE },
    torso: t,
    head: t + 4,
    nearArm: { upper: 0, lower: 0 },
    farArm: { upper: 0, lower: 0 },
    nearLeg: leg,
    farLeg: leg,
  };
  return p;
}

/** Torso angle that puts the shoulder joint at height `y` (toes pinned). */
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

/** Heel of the flat hands on the floor, under the shoulder of the straight-arm plank. */
// Hands sit nearer the bottom shoulder position (the shoulders travel forward as the
// body pivots on the toes), so the forearms stay near vertical with the elbows back.
const sx = (y: number) => solvePose(body(tiltFor(y))).shoulder.x;
const WRIST = { x: r1(sx(61.8) * 0.2 + sx(27) * 0.8), y: 5 };

/** Plank with the shoulder at height `y`, hands flat on WRIST. */
function plank(y: number): Pose {
  const p = body(tiltFor(y));
  const arm: Limb2 = { ...twoBone(solvePose(p).shoulder, WRIST, SEGMENT.upperArm, SEGMENT.forearm, true), end: 90 };
  return { ...p, nearArm: arm, farArm: arm };
}

export const longBandPushUp: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: plank(61.8),
  finish: plank(27),
  props: [
    { type: 'mat', attach: 'fixed', at: { x: 75, y: 0 }, length: 190 },
    { type: 'long_loop_band', attach: 'upper_back', anchor: { x: WRIST.x + 4, y: 1 } },
  ],
  motionChecked: false,
  labels: { start: 'Arms straight', finish: 'Lower' },
  depth: 0,
  motion: 'auto',
};
export default longBandPushUp;
