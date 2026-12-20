import type { Limb2, Pose } from '@reprhythm/contracts';
import { jointPoint, solvePose } from './kinematics.js';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function mixLimb(a: Limb2, b: Limb2, t: number, defEnd: (l: Limb2) => number): Limb2 {
  const out: Limb2 = { upper: mix(a.upper, b.upper, t), lower: mix(a.lower, b.lower, t) };
  if (a.end !== undefined || b.end !== undefined) out.end = mix(a.end ?? defEnd(a), b.end ?? defEnd(b), t);
  return out;
}

/**
 * Blend two poses (t = 0 → a, t = 1 → b). Angles are blended linearly as
 * authored (no shortest-path wrapping, so 0 → 180 swings forward through 90).
 * The anchor stays on a's joint; if b anchors a different joint, b's position
 * of a's joint is used so the pinned point moves smoothly.
 * `view` must match the pose set's view when anchors differ.
 */
export function interpolatePose(a: Pose, b: Pose, t: number, view: 'side' | 'front' = 'side'): Pose {
  let bx = b.anchor.x;
  let by = b.anchor.y;
  if (b.anchor.joint !== a.anchor.joint) {
    const p = jointPoint(solvePose(b, { view }), a.anchor.joint);
    bx = p.x;
    by = p.y;
  }
  const foot = (l: Limb2) => l.lower + 90;
  const hand = (l: Limb2) => l.lower;
  const out: Pose = {
    anchor: { joint: a.anchor.joint, x: mix(a.anchor.x, bx, t), y: mix(a.anchor.y, by, t) },
    torso: mix(a.torso, b.torso, t),
    nearArm: mixLimb(a.nearArm, b.nearArm, t, hand),
    farArm: mixLimb(a.farArm, b.farArm, t, hand),
    nearLeg: mixLimb(a.nearLeg, b.nearLeg, t, foot),
    farLeg: mixLimb(a.farLeg, b.farLeg, t, foot),
  };
  if (a.head !== undefined || b.head !== undefined) out.head = mix(a.head ?? a.torso, b.head ?? b.torso, t);
  if (a.shoulderLift !== undefined || b.shoulderLift !== undefined) {
    out.shoulderLift = mix(a.shoulderLift ?? 0, b.shoulderLift ?? 0, t);
  }
  return out;
}
