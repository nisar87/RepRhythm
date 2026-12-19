import { HALF_THICKNESS, SEGMENT } from '@reprhythm/contracts';
import type { Canvas, Layer } from './canvas.js';
import { add, lerp, mul, perpCW, type SideJoints, type Skeleton, type Vec } from './kinematics.js';
import type { Theme } from './theme.js';

type Seg = { a: Vec; b: Vec; w: number };

const HALO = 2.5;

function chain(c: Canvas, layer: Layer, segs: Seg[], color: string, halo: string | null, extra: (fill: boolean) => void) {
  c.to(layer);
  if (halo) {
    for (const s of segs) c.line(s.a, s.b, { stroke: halo, width: s.w + HALO * 2 });
    extra(false);
  }
  for (const s of segs) c.line(s.a, s.b, { stroke: color, width: s.w });
  extra(true);
}

function footShape(s: SideJoints): Vec[] {
  const u = s.footDir;
  const n = s.footUp;
  // Rounded shoe: sole heel → toe, then up over the instep back to the ankle.
  return [
    s.heel,
    add(s.toe, mul(u, -1)),
    add(add(s.toe, mul(n, 3.5)), mul(u, -4)),
    add(s.ankle, mul(u, 3)),
    add(s.ankle, mul(u, -3.5)),
    add(s.heel, mul(n, 3)),
  ];
}

function limbSet(c: Canvas, layer: Layer, s: SideJoints, color: string, halo: string | null, view: 'side' | 'front') {
  const legSegs: Seg[] = [
    { a: s.hip, b: s.knee, w: HALF_THICKNESS.thigh * 2 },
    { a: s.knee, b: s.ankle, w: HALF_THICKNESS.shin * 2 },
  ];
  const foot = view === 'side' ? footShape(s) : [s.heel, s.toe, add(s.toe, { x: 0, y: 4 }), add(s.ankle, { x: 0, y: 1 })];
  chain(c, layer, legSegs, color, halo, (fill) => {
    c.polyline(foot, fill ? { fill: color, stroke: color, width: 3 } : { fill: halo!, stroke: halo!, width: 3 + HALO * 2 }, true);
  });
  const armSegs: Seg[] = [
    { a: s.shoulder, b: s.elbow, w: HALF_THICKNESS.upperArm * 2 },
    { a: s.elbow, b: s.wrist, w: HALF_THICKNESS.forearm * 2 },
    { a: s.wrist, b: lerp(s.wrist, s.grip, 0.6), w: HALF_THICKNESS.hand * 2 },
  ];
  chain(c, layer, armSegs, color, halo, (fill) => {
    c.circle(s.grip, fill ? 5 : 5 + HALO, { fill: fill ? color : halo! });
  });
}

/** Draw the body. Far limbs → torso/head → near limbs, using canvas layers. */
export type MuscleRegion = 'chest' | 'abs' | 'upper_back' | 'lats' | 'glutes' | 'quads' | 'hamstrings' | 'calves' | 'shoulders' | 'biceps' | 'triceps';

export function drawFigure(c: Canvas, sk: Skeleton, theme: Theme, opts: { opacity?: number; highlight?: readonly MuscleRegion[] } = {}) {
  const hl = theme.highlight && opts.highlight?.length ? new Set(opts.highlight) : null;
  const halo = theme.background === 'none' ? null : theme.background;
  const near = theme.near;
  const far = sk.view === 'front' ? theme.near : theme.far;

  limbSet(c, 'far', sk.far, far, halo, sk.view);

  // Torso + neck + head.
  c.to('torso');
  const d = sk.torsoDir;
  const fwd = perpCW(d);
  const hd = sk.headDir;
  const hfwd = perpCW(hd);
  const neckBase = add(sk.shoulder, mul(d, -2));
  const neckTop = add(sk.head, mul(hd, -SEGMENT.headRadius + 2));

  const torsoShape: () => Vec[] =
    sk.view === 'side'
      ? () => {
          // Tapered rounded torso: a bit fuller at the chest, narrower at the waist.
          const P = add(sk.pelvis, mul(d, 1));
          const S = add(sk.shoulder, mul(d, -1));
          const at = (t: number, k: number) => add(lerp(P, S, t), mul(fwd, k));
          return [at(0, 5), at(0.45, 6.5), at(0.75, 8), at(1, 5), at(1, -5), at(0.7, -7.5), at(0.35, -6.5), at(0, -6)];
        }
      : () => {
          const across = perpCW(d);
          const P = sk.pelvis;
          const S = sk.shoulder;
          const at = (t: number, k: number) => add(lerp(P, S, t), mul(across, k));
          return [at(-0.05, -11), at(-0.05, 11), at(0.5, 11), at(0.92, 15), at(1.02, 12), at(1.02, -12), at(0.92, -15), at(0.5, -11)];
        };
  const shape = torsoShape();
  const torsoStroke = sk.view === 'side' ? 9 : 6;
  if (halo) {
    c.polyline(shape, { fill: halo, stroke: halo, width: torsoStroke + HALO * 2 }, true);
    c.line(neckBase, neckTop, { stroke: halo, width: 9 + HALO * 2 });
    c.circle(sk.head, SEGMENT.headRadius + HALO, { fill: halo });
  }
  c.polyline(shape, { fill: near, stroke: near, width: torsoStroke }, true);
  c.line(neckBase, neckTop, { stroke: near, width: 9 });
  c.circle(sk.head, SEGMENT.headRadius, { fill: near });
  if (hl && sk.view === 'side') {
    const P = add(sk.pelvis, mul(d, 1));
    const S = add(sk.shoulder, mul(d, -1));
    const at = (t: number, k: number) => add(lerp(P, S, t), mul(fwd, k));
    const paint = (pts: Vec[]) => c.polyline(pts, { fill: theme.highlight!, stroke: theme.highlight!, width: 3 }, true);
    if (hl.has('chest')) paint([at(0.58, 7), at(0.82, 7.6), at(0.95, 4.5), at(0.95, 1.5), at(0.6, 2)]);
    if (hl.has('abs')) paint([at(0.12, 4.5), at(0.5, 6), at(0.5, 2.5), at(0.12, 1.5)]);
    if (hl.has('upper_back')) paint([at(0.65, -6.8), at(0.95, -4.5), at(0.95, -1.5), at(0.65, -2)]);
    if (hl.has('lats')) paint([at(0.35, -6.2), at(0.75, -7.2), at(0.75, -2.5), at(0.35, -2)]);
    if (hl.has('glutes')) {
      const back = mul(fwd, -1);
      const thighDir = sk.near.knee.x === sk.near.hip.x && sk.near.knee.y === sk.near.hip.y ? d : mul(add(sk.near.knee, mul(sk.near.hip, -1)), 1 / 44);
      c.polyline([add(P, mul(back, 6.5)), add(add(P, mul(d, 6)), mul(back, 5)), add(P, mul(back, 1)), add(add(P, mul(thighDir, 12)), mul(back, 0))], { fill: theme.highlight!, stroke: theme.highlight!, width: 7 }, true);
    }
  }
  if (sk.view === 'side') {
    // Nose bump and eye show which way the figure faces.
    c.circle(add(add(sk.head, mul(hfwd, 11)), mul(hd, -1)), 3.2, { fill: near });
    const eyeColor = halo ?? theme.background;
    if (eyeColor !== 'none') c.circle(add(add(sk.head, mul(hfwd, 5.5)), mul(hd, 2.5)), 1.7, { fill: eyeColor });
  } else {
    const eyeColor = halo;
    if (eyeColor) {
      const across = perpCW(hd);
      c.circle(add(add(sk.head, mul(across, -4.5)), mul(hd, 2)), 1.6, { fill: eyeColor });
      c.circle(add(add(sk.head, mul(across, 4.5)), mul(hd, 2)), 1.6, { fill: eyeColor });
    }
  }

  limbSet(c, 'near', sk.near, near, halo, sk.view);
  if (hl) {
    c.to('near');
    const n = sk.near;
    const band = (a: Vec, b: Vec, w: number) => c.line(lerp(a, b, 0.18), lerp(a, b, 0.78), { stroke: theme.highlight!, width: w });
    if (hl.has('quads') || hl.has('hamstrings')) band(n.hip, n.knee, HALF_THICKNESS.thigh * 1.1);
    if (hl.has('calves')) band(n.knee, n.ankle, HALF_THICKNESS.shin * 1.1);
    if (hl.has('biceps') || hl.has('triceps')) band(n.shoulder, n.elbow, HALF_THICKNESS.upperArm * 1.1);
    if (hl.has('shoulders')) c.circle(n.shoulder, HALF_THICKNESS.upperArm * 0.95, { fill: theme.highlight! });
  }
  void opts;
}
