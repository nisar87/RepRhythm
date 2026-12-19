/** Incline plank: standing facing a bench with hands on its edge → feet walked back into a straight leaning plank on straight arms. */
import type { Limb2, Pose, PoseSet } from '@reprhythm/contracts';
import { SEGMENT } from '@reprhythm/contracts';
import { limbDir, solvePose, type Vec } from '../src/kinematics.js';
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
/** Bisection on t in [lo, hi] so that f(t) = 0 (f increasing in t). */
function solve(f: (t: number) => number, lo: number, hi: number): number {
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) hi = mid;
    else lo = mid;
  }
  return r1((lo + hi) / 2);
}

const BENCH_TOP = 44;
const TOE = { x: 0, y: 0 };

/** Straight body from the pinned toes at torso angle t (arms set later). */
function body(t: number): Pose {
  const leg: Limb2 = { upper: -t, lower: -t, end: -t + 112 };
  return { anchor: { joint: 'nearToe', ...TOE }, torso: t, head: t + 2, nearArm: { upper: 0, lower: 0 }, farArm: { upper: 0, lower: 0 }, nearLeg: leg, farLeg: leg };
}
/** Straight arms about perpendicular to the body, wrists on the bench top. */
const armAngle = (t: number) => 80 - t;
const wristOf = (t: number) => {
  const s = solvePose(body(t)).shoulder;
  const d = limbDir(armAngle(t));
  return { x: s.x + d.x * (SEGMENT.upperArm + SEGMENT.forearm), y: s.y + d.y * (SEGMENT.upperArm + SEGMENT.forearm) };
};
const T_TOP = solve((t) => -(wristOf(t).y - (BENCH_TOP + 5)), 30, 80);
const WRIST = { x: r1(wristOf(T_TOP).x), y: BENCH_TOP + 5 };

function withArms(p: Pose): Pose {
  const arm: Limb2 = { ...twoBone(solvePose(p).shoulder, WRIST, SEGMENT.upperArm, SEGMENT.forearm, true), end: 90 };
  return { ...p, nearArm: arm, farArm: arm };
}

// Start: standing close to the bench, feet together, hinged forward with straight arms on the edge.
function standing(t: number): Pose {
  const leg: Limb2 = { upper: 6, lower: 0, end: 90 };
  return { anchor: { joint: 'nearToe', x: WRIST.x - 38, y: 0 }, torso: t, head: t - 10, nearArm: { upper: 0, lower: 0 }, farArm: { upper: 0, lower: 0 }, nearLeg: leg, farLeg: leg };
}
const reach = (t: number) => {
  const s = solvePose(standing(t)).shoulder;
  return Math.hypot(s.x - WRIST.x, s.y - WRIST.y);
};
const start = withArms(standing(solve((t) => -(reach(t) - 56.9), 30, 89)));
// Finish: the straight-arm leaning plank.
const finish = withArms(body(T_TOP));

export const inclinePlank: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'flat_bench', attach: 'fixed', at: { x: WRIST.x - 4 + 50, y: BENCH_TOP }, length: 100 }],
  motionChecked: false,
  labels: { start: 'Hands on bench', finish: 'Hold' },
  depth: 0,
  motion: 'hips',
};
export default inclinePlank;
