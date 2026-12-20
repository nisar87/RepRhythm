/**
 * Forward kinematics for the mannequin. Works in "author space": the figure
 * faces +x, y is up, floor at y = 0. Mirroring for `facing: 'left'` happens at
 * render time only, so validation and props never need to care about it.
 */
import { HALF_THICKNESS, SEGMENT } from '@reprhythm/contracts';
import type { JointName, Limb2, Pose, PoseSet } from '@reprhythm/contracts';

export interface Vec {
  x: number;
  y: number;
}

export const v = (x: number, y: number): Vec => ({ x, y });
export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
export const mul = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k });
export const lerp = (a: Vec, b: Vec, t: number): Vec => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const len = (a: Vec): number => Math.hypot(a.x, a.y);
export const dist = (a: Vec, b: Vec): number => len(sub(a, b));
export const norm = (a: Vec): Vec => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
};
/** Rotate 90° counter-clockwise. For a limb pointing down this gives its anterior (front) side. */
export const perpCCW = (a: Vec): Vec => ({ x: -a.y, y: a.x });
export const perpCW = (a: Vec): Vec => ({ x: a.y, y: -a.x });

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Limb convention: 0 = down, +90 = forward (+x), 180 = up. */
export function limbDir(deg: number): Vec {
  return { x: Math.sin(rad(deg)), y: -Math.cos(rad(deg)) };
}
/** Torso/head convention: 0 = up, +90 = forward (+x). */
export function torsoDir(deg: number): Vec {
  return { x: Math.sin(rad(deg)), y: Math.cos(rad(deg)) };
}

export interface SideJoints {
  hip: Vec;
  shoulder: Vec;
  elbow: Vec;
  wrist: Vec;
  grip: Vec;
  knee: Vec;
  ankle: Vec;
  heel: Vec;
  toe: Vec;
  /** Unit vector heel → toe and the foot's "up" normal. */
  footDir: Vec;
  footUp: Vec;
  handDir: Vec;
}

export interface Skeleton {
  view: 'side' | 'front';
  pelvis: Vec;
  shoulder: Vec;
  /** Head centre. */
  head: Vec;
  /** Unit vector hip → shoulder. */
  torsoDir: Vec;
  headDir: Vec;
  near: SideJoints;
  far: SideJoints;
}

function footAngle(leg: Limb2): number {
  return leg.end ?? leg.lower + 90;
}
function handAngle(arm: Limb2): number {
  return arm.end ?? arm.lower;
}

function sideChain(
  hip: Vec,
  shoulder: Vec,
  arm: Limb2,
  leg: Limb2,
  dir: (deg: number) => Vec,
  front: boolean,
): SideJoints {
  const elbow = add(shoulder, mul(dir(arm.upper), SEGMENT.upperArm * (arm.foreshorten ?? 1)));
  const wrist = add(elbow, mul(dir(arm.lower), SEGMENT.forearm * (arm.foreshortenLower ?? 1)));
  const handDir = dir(front ? arm.end ?? arm.lower : handAngle(arm));
  const grip = add(wrist, mul(handDir, SEGMENT.grip * (arm.foreshortenLower ?? 1)));
  const knee = add(hip, mul(dir(leg.upper), SEGMENT.thigh * (leg.foreshorten ?? 1)));
  const ankle = add(knee, mul(dir(leg.lower), SEGMENT.shin * (leg.foreshortenLower ?? 1)));
  let footDir: Vec;
  let footUp: Vec;
  if (front) {
    // Front view: foot seen from the front, a short stub pointing slightly outward.
    const outward = dir(90);
    footDir = norm(add(outward, v(0, 0)));
    footUp = v(0, 1);
    const heel = add(ankle, v(-outward.x * 3, -SEGMENT.ankleHeight));
    const toe = add(heel, mul(outward, 12));
    return { hip, shoulder, elbow, wrist, grip, knee, ankle, heel, toe, footDir, footUp, handDir };
  }
  const f = footAngle(leg);
  footDir = limbDir(f);
  footUp = limbDir(f + 90);
  const heel = add(ankle, add(mul(footDir, -SEGMENT.heelBack), mul(footUp, -SEGMENT.ankleHeight)));
  const toe = add(ankle, add(mul(footDir, SEGMENT.toeFront), mul(footUp, -SEGMENT.ankleHeight)));
  return { hip, shoulder, elbow, wrist, grip, knee, ankle, heel, toe, footDir, footUp, handDir };
}

/** Skeleton with the pelvis at the origin (before anchoring). */
function rawSkeleton(pose: Pose, view: 'side' | 'front'): Skeleton {
  const pelvis = v(0, 0);
  const td = torsoDir(pose.torso);
  const hd = torsoDir(pose.head ?? pose.torso);
  const shoulder = mul(td, SEGMENT.torso);
  const head = add(shoulder, mul(hd, SEGMENT.neck + SEGMENT.headRadius));
  const armShoulder = add(shoulder, mul(td, pose.shoulderLift ?? 0));
  if (view === 'side') {
    return {
      view,
      pelvis,
      shoulder,
      head,
      torsoDir: td,
      headDir: hd,
      near: sideChain(pelvis, armShoulder, pose.nearArm, pose.nearLeg, limbDir, false),
      far: sideChain(pelvis, armShoulder, pose.farArm, pose.farLeg, limbDir, false),
    };
  }
  // Front view. "near" = viewer's left (−x), "far" = viewer's right (+x).
  const across = perpCW(td); // toward viewer's right
  const leftDir = (deg: number) => v(-Math.sin(rad(deg)), -Math.cos(rad(deg)));
  const rightDir = (deg: number) => v(Math.sin(rad(deg)), -Math.cos(rad(deg)));
  const hipHalf = 9;
  const shHalf = 17;
  return {
    view,
    pelvis,
    shoulder,
    head,
    torsoDir: td,
    headDir: hd,
    near: sideChain(add(pelvis, mul(across, -hipHalf)), add(armShoulder, mul(across, -shHalf)), pose.nearArm, pose.nearLeg, leftDir, true),
    far: sideChain(add(pelvis, mul(across, hipHalf)), add(armShoulder, mul(across, shHalf)), pose.farArm, pose.farLeg, rightDir, true),
  };
}

export function jointPoint(sk: Skeleton, joint: JointName): Vec {
  switch (joint) {
    case 'pelvis':
      return sk.pelvis;
    case 'shoulder':
      return sk.shoulder;
    case 'head':
      return sk.head;
  }
  const side = joint.startsWith('near') ? sk.near : sk.far;
  const key = joint.replace(/^(near|far)/, '');
  const k = (key.charAt(0).toLowerCase() + key.slice(1)) as 'elbow' | 'wrist' | 'grip' | 'knee' | 'ankle' | 'heel' | 'toe';
  return side[k];
}

function translateSkeleton(sk: Skeleton, d: Vec): Skeleton {
  const tv = (p: Vec) => add(p, d);
  const ts = (s: SideJoints): SideJoints => ({
    ...s,
    hip: tv(s.hip),
    shoulder: tv(s.shoulder),
    elbow: tv(s.elbow),
    wrist: tv(s.wrist),
    grip: tv(s.grip),
    knee: tv(s.knee),
    ankle: tv(s.ankle),
    heel: tv(s.heel),
    toe: tv(s.toe),
  });
  return { ...sk, pelvis: tv(sk.pelvis), shoulder: tv(sk.shoulder), head: tv(sk.head), near: ts(sk.near), far: ts(sk.far) };
}

/** A body part as a capsule (segment with a radius) for floor/bounds checks. */
export interface Capsule {
  name: string;
  a: Vec;
  b: Vec;
  r: number;
}

export function bodyCapsules(sk: Skeleton): Capsule[] {
  const caps: Capsule[] = [
    { name: 'torso', a: sk.pelvis, b: sk.shoulder, r: HALF_THICKNESS.torso },
    { name: 'head', a: sk.head, b: sk.head, r: HALF_THICKNESS.head },
  ];
  for (const [label, s] of [
    ['near', sk.near],
    ['far', sk.far],
  ] as const) {
    caps.push(
      { name: `${label} thigh`, a: s.hip, b: s.knee, r: HALF_THICKNESS.thigh },
      { name: `${label} shin`, a: s.knee, b: s.ankle, r: HALF_THICKNESS.shin },
      { name: `${label} foot`, a: s.heel, b: s.toe, r: 0 },
      { name: `${label} upper arm`, a: s.shoulder, b: s.elbow, r: HALF_THICKNESS.upperArm },
      { name: `${label} forearm`, a: s.elbow, b: s.wrist, r: HALF_THICKNESS.forearm },
      { name: `${label} hand`, a: s.wrist, b: s.grip, r: HALF_THICKNESS.hand },
    );
  }
  return caps;
}

/** Lowest y reached by any body part (including its thickness). */
export function lowestPoint(sk: Skeleton): { y: number; part: string } {
  let best = { y: Infinity, part: '' };
  for (const c of bodyCapsules(sk)) {
    const y = Math.min(c.a.y, c.b.y) - c.r;
    if (y < best.y) best = { y, part: c.name };
  }
  return best;
}

export interface SolveOptions {
  view?: 'side' | 'front';
  ground?: 'auto' | 'fixed';
}

/** Full forward kinematics: anchor the named joint, then optionally auto-ground. */
export function solvePose(pose: Pose, opts: SolveOptions = {}): Skeleton {
  const view = opts.view ?? 'side';
  const raw = rawSkeleton(pose, view);
  const at = jointPoint(raw, pose.anchor.joint);
  let sk = translateSkeleton(raw, v(pose.anchor.x - at.x, pose.anchor.y - at.y));
  if (opts.ground === 'auto') {
    const low = lowestPoint(sk);
    sk = translateSkeleton(sk, v(0, -low.y));
  }
  return sk;
}

export function solveFrame(set: Pick<PoseSet, 'view' | 'ground'> & { depth?: number }, pose: Pose): Skeleton {
  const sk = solvePose(pose, { view: set.view, ground: set.ground });
  const dx = set.view === 'side' ? (set.depth ?? 0) : 0;
  if (!dx) return sk;
  const f = sk.far;
  const sh = (v: Vec): Vec => ({ x: v.x + dx, y: v.y });
  return {
    ...sk,
    far: { ...f, hip: sh(f.hip), shoulder: sh(f.shoulder), elbow: sh(f.elbow), wrist: sh(f.wrist), grip: sh(f.grip), knee: sh(f.knee), ankle: sh(f.ankle), heel: sh(f.heel), toe: sh(f.toe) },
  };
}
