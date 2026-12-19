/**
 * Authoring helpers: two-bone inverse kinematics for side view. Use them to
 * put hands on a bar or feet on a spot without trial and error, then paste
 * the resulting numbers into the pose (or call these in a TS sample).
 */
import { SEGMENT } from '@reprhythm/contracts';
import type { Limb2, Pose } from '@reprhythm/contracts';
import { dist, solvePose, sub, type Vec } from './kinematics.js';

const deg = (r: number) => (r * 180) / Math.PI;
/** Limb-convention angle (0 = down, +90 = forward) of a vector. */
export function limbAngleOf(d: Vec): number {
  return deg(Math.atan2(d.x, -d.y));
}

function twoBone(from: Vec, to: Vec, l1: number, l2: number, bendForward: boolean): { upper: number; lower: number; reached: boolean } {
  const D = sub(to, from);
  const raw = dist(from, to);
  const d = Math.min(Math.max(raw, Math.abs(l1 - l2) + 1e-6), l1 + l2 - 1e-6);
  const base = limbAngleOf(D);
  const alpha = deg(Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const upper = bendForward ? base - alpha : base + alpha;
  const rad = (upper * Math.PI) / 180;
  const elbow = { x: from.x + l1 * Math.sin(rad), y: from.y - l1 * Math.cos(rad) };
  const lower = limbAngleOf(sub(to, elbow));
  return { upper, lower: wrapNear(lower, upper), reached: Math.abs(raw - d) < 0.5 };
}

function wrapNear(a: number, ref: number): number {
  let x = a;
  while (x - ref > 180) x -= 360;
  while (x - ref < -180) x += 360;
  return x;
}

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * Arm angles that put the hand's grip point at `target` (author space), wrist
 * straight. `bend`: 'natural' = elbow flexes normally (forearm rotates
 * forward); 'projected' = elbow appears bent backward (arm out to the side,
 * e.g. hands on a back-squat bar) — such limbs get `projected: true`.
 * Throws if the target is out of reach unless `allowShort`.
 */
export function reachArm(pose: Pose, side: 'near' | 'far', target: Vec, bend: 'natural' | 'projected' = 'natural', allowShort = false): Limb2 {
  const sk = solvePose(pose);
  const r = twoBone(sk.shoulder, target, SEGMENT.upperArm, SEGMENT.forearm + SEGMENT.grip, bend === 'natural');
  if (!r.reached && !allowShort) throw new Error(`reachArm: target (${target.x}, ${target.y}) is out of reach for the ${side} arm`);
  const limb: Limb2 = { upper: round(r.upper), lower: round(r.lower) };
  if (bend === 'projected') limb.projected = true;
  return limb;
}

/** Leg angles that put the ANKLE at `target`, knee bending normally. Foot angle kept from `end` (default flat, 90). */
export function reachLeg(pose: Pose, side: 'near' | 'far', target: Vec, end = 90, allowShort = false): Limb2 {
  const sk = solvePose(pose);
  const r = twoBone(sk.pelvis, target, SEGMENT.thigh, SEGMENT.shin, false);
  if (!r.reached && !allowShort) throw new Error(`reachLeg: target (${target.x}, ${target.y}) is out of reach for the ${side} leg`);
  return { upper: round(r.upper), lower: round(r.lower), end };
}
