import { HALF_THICKNESS } from '@reprhythm/contracts';
import type { Prop } from '@reprhythm/contracts';
import type { Canvas } from './canvas.js';
import { add, lerp, limbDir, mul, norm, perpCCW, perpCW, sub, v, type Skeleton, type Vec } from './kinematics.js';
import type { Theme } from './theme.js';

const avg = (a: Vec, b: Vec) => lerp(a, b, 0.5);

/** Where an attached prop sits on the body (author space). */
export function attachPoint(sk: Skeleton, p: Prop): Vec {
  const fwd = perpCW(sk.torsoDir);
  const t = (k: number) => lerp(sk.pelvis, sk.shoulder, k);
  const both = (f: (s: Skeleton['near']) => Vec) => avg(f(sk.near), f(sk.far));
  let base: Vec;
  switch (p.attach) {
    case 'hands':
      base = both((s) => s.grip);
      break;
    case 'near_hand':
      base = sk.near.grip;
      break;
    case 'far_hand':
      base = sk.far.grip;
      break;
    case 'upper_back':
      base = sk.view === 'side' ? add(t(0.96), mul(fwd, -(HALF_THICKNESS.torso + 2))) : add(sk.shoulder, mul(sk.torsoDir, 4));
      break;
    case 'front_shoulders':
      base = sk.view === 'side' ? add(t(0.95), mul(fwd, HALF_THICKNESS.torso + 3)) : add(sk.shoulder, mul(sk.torsoDir, 2));
      break;
    case 'chest':
      base = sk.view === 'side' ? add(t(0.78), mul(fwd, HALF_THICKNESS.torso + 6)) : t(0.78);
      break;
    case 'hips':
      base = sk.view === 'side' ? add(t(0.02), mul(fwd, HALF_THICKNESS.torso + 6)) : sk.pelvis;
      break;
    case 'thighs':
      base = both((s) => lerp(s.hip, s.knee, 0.5));
      break;
    case 'knees':
      base = both((s) => lerp(s.hip, s.knee, 0.8));
      break;
    case 'shins':
      base = both((s) => lerp(s.knee, s.ankle, 0.5));
      break;
    case 'ankles':
      base = both((s) => lerp(s.knee, s.ankle, 0.85));
      break;
    case 'feet':
      base = both((s) => avg(s.heel, s.toe));
      break;
    case 'near_knee':
    case 'far_knee':
      base = lerp(sk[p.attach === 'near_knee' ? 'near' : 'far'].hip, sk[p.attach === 'near_knee' ? 'near' : 'far'].knee, 0.8);
      break;
    case 'near_ankle':
    case 'far_ankle': {
      const s = sk[p.attach === 'near_ankle' ? 'near' : 'far'];
      base = lerp(s.knee, s.ankle, 0.85);
      break;
    }
    case 'near_foot':
    case 'far_foot': {
      const s = sk[p.attach === 'near_foot' ? 'near' : 'far'];
      base = avg(s.heel, s.toe);
      break;
    }
    case 'fixed':
      return p.at ?? v(0, 0);
  }
  return p.at ? add(base, p.at) : base;
}

/** Unit direction of the limb segment the prop is attached to (for orienting bands/pads). */
type Side = Skeleton['near'];
const LEG_POINT = {
  thighs: (s: Side) => lerp(s.hip, s.knee, 0.5),
  knees: (s: Side) => lerp(s.hip, s.knee, 0.8),
  shins: (s: Side) => lerp(s.knee, s.ankle, 0.5),
  ankles: (s: Side) => lerp(s.knee, s.ankle, 0.85),
  feet: (s: Side) => avg(s.heel, s.toe),
};
const NEAR_ATTACH = { thighs: 'near_knee', knees: 'near_knee', shins: 'near_ankle', ankles: 'near_ankle', feet: 'near_foot' } as const;
const FAR_ATTACH = { thighs: 'far_knee', knees: 'far_knee', shins: 'far_ankle', ankles: 'far_ankle', feet: 'far_foot' } as const;

function segmentDir(sk: Skeleton, p: Prop): { dir: Vec; half: number } {
  const s = p.attach?.startsWith('far_') ? sk.far : sk.near;
  switch (p.attach) {
    case 'near_knee':
    case 'far_knee':
      return { dir: norm(sub(s.knee, s.hip)), half: HALF_THICKNESS.thigh };
    case 'near_ankle':
    case 'far_ankle':
      return { dir: norm(sub(s.ankle, s.knee)), half: HALF_THICKNESS.shin };
    case 'near_foot':
    case 'far_foot':
      return { dir: s.footUp, half: 5 };
    case 'thighs':
    case 'knees':
      return { dir: norm(sub(s.knee, s.hip)), half: HALF_THICKNESS.thigh };
    case 'shins':
    case 'ankles':
      return { dir: norm(sub(s.ankle, s.knee)), half: HALF_THICKNESS.shin };
    case 'feet':
      return { dir: s.footUp, half: 5 };
    default:
      return { dir: norm(sub(s.wrist, s.elbow)), half: HALF_THICKNESS.forearm };
  }
}

function roundedRect(c: Canvas, center: Vec, along: Vec, halfLen: number, halfW: number, style: Parameters<Canvas['polyline']>[1]) {
  const across = perpCCW(along);
  const pts = [
    add(add(center, mul(along, halfLen)), mul(across, halfW)),
    add(add(center, mul(along, halfLen)), mul(across, -halfW)),
    add(add(center, mul(along, -halfLen)), mul(across, -halfW)),
    add(add(center, mul(along, -halfLen)), mul(across, halfW)),
  ];
  c.polyline(pts, style, true);
}

function plateDisc(c: Canvas, at: Vec, r: number, th: Theme) {
  c.circle(at, r, { fill: th.load, stroke: th.loadDetail, width: 2, halo: true });
  c.circle(at, r * 0.62, { fill: 'none', stroke: th.loadDetail, width: 1.2, opacity: 0.55 });
  c.circle(at, 3.2, { fill: th.loadDetail });
}

function dumbbell(c: Canvas, at: Vec, dir: Vec, th: Theme, scale = 1) {
  const half = 8 * scale;
  c.line(add(at, mul(dir, -half)), add(at, mul(dir, half)), { stroke: th.loadDetail, width: 3.5 });
  for (const sgn of [-1, 1]) {
    roundedRect(c, add(at, mul(dir, sgn * (half + 3.5 * scale))), dir, 3.5 * scale, 7.5 * scale, {
      fill: th.load,
      stroke: th.load,
      width: 3,
      halo: true,
    });
  }
}

function pulley(c: Canvas, at: Vec, th: Theme) {
  c.circle(at, 6, { fill: th.equipmentFill, stroke: th.equipment, width: 2.5 });
  c.circle(at, 1.8, { fill: th.equipment });
}

/** Draw one prop. Layers: structural parts go 'back', loads/bands/pads go 'front'. */
export function drawProp(c: Canvas, sk: Skeleton, p: Prop, th: Theme) {
  const side = sk.view === 'side';
  const eq = { stroke: th.equipment, fill: th.equipmentFill, width: 3 };
  switch (p.type) {
    case 'barbell':
    case 'ez_bar': {
      const at = attachPoint(sk, p);
      const r = p.size ?? (p.type === 'barbell' ? 17 : 13);
      c.to('front');
      if (side) {
        plateDisc(c, at, r, th);
      } else {
        const half = p.type === 'barbell' ? 75 : 45;
        c.line(add(at, v(-half - 14, 0)), add(at, v(half + 14, 0)), { stroke: th.loadDetail, width: 3.5, halo: true });
        for (const sgn of [-1, 1]) {
          roundedRect(c, add(at, v(sgn * (half + 4), 0)), v(1, 0), 3, r, { fill: th.load, stroke: th.load, width: 3, halo: true });
        }
      }
      return;
    }
    case 'plate': {
      c.to('front');
      plateDisc(c, attachPoint(sk, p), p.size ?? 15, th);
      return;
    }
    case 'dumbbell': {
      c.to('front');
      const at = attachPoint(sk, p);
      let dir: Vec;
      if (p.angle !== undefined) dir = limbDir(p.angle);
      else if (!side) dir = v(1, 0);
      else {
        const s = p.attach === 'far_hand' ? sk.far : sk.near;
        dir = perpCCW(norm(sub(s.wrist, s.elbow)));
      }
      dumbbell(c, at, dir, th, (p.size ?? 10) / 10);
      if (p.attach === 'hands' && side) {
        // One dumbbell per hand: the far one sits behind.
        c.to('far');
        const s = sk.far;
        dumbbell(c, s.grip, p.angle !== undefined ? limbDir(p.angle) : perpCCW(norm(sub(s.wrist, s.elbow))), th, (p.size ?? 10) / 10);
      }
      return;
    }
    case 'kettlebell': {
      c.to('front');
      const at = attachPoint(sk, p);
      const r = p.size ?? 11;
      const center = add(at, v(0, -(r + 7)));
      c.path(
        [
          ['M', add(at, v(-r * 0.55, -(r * 0.9 + 5)))],
          ['C', add(at, v(-r * 0.7, 3)), add(at, v(r * 0.7, 3)), add(at, v(r * 0.55, -(r * 0.9 + 5)))],
        ],
        { stroke: th.load, width: 3.5, halo: true },
      );
      c.circle(center, r, { fill: th.load, stroke: th.load, width: 1, halo: true });
      c.line(add(center, v(-r * 0.6, -r * 0.85)), add(center, v(r * 0.6, -r * 0.85)), { stroke: th.load, width: 4 });
      return;
    }
    case 'flat_bench': {
      c.to('back');
      const L = p.length ?? 110;
      const top = p.at ?? v(0, p.height ?? 44);
      const y = top.y;
      roundedRect(c, v(top.x, y - 4), v(1, 0), L / 2, 4, { fill: th.equipmentFill, stroke: th.equipment, width: 2.5 });
      for (const sgn of [-1, 1]) {
        const x = top.x + sgn * (L / 2 - 14);
        c.line(v(x, y - 8), v(x, 0), { stroke: th.equipment, width: 5, cap: 'butt' });
        c.line(v(x - 9, 1.5), v(x + 9, 1.5), { stroke: th.equipment, width: 3 });
      }
      return;
    }
    case 'incline_bench': {
      c.to('back');
      const at = p.at ?? v(0, p.height ?? 44);
      const a = p.angle ?? 45;
      const back = v(-Math.sin((a * Math.PI) / 180), Math.cos((a * Math.PI) / 180));
      const seatFront = add(at, v(38, 0));
      roundedRect(c, v(at.x + 19, at.y - 4), v(1, 0), 19, 4, { ...eq, width: 2.5 });
      const L = p.length ?? 95;
      const n = perpCW(back);
      roundedRect(c, add(add(at, mul(back, L / 2)), mul(n, -4)), back, L / 2, 4, { ...eq, width: 2.5 });
      c.line(add(at, v(0, -8)), v(at.x, 0), { stroke: th.equipment, width: 5, cap: 'butt' });
      c.line(add(add(at, mul(back, L * 0.55)), mul(n, -8)), v(at.x + back.x * L * 0.55 - 10, 0), { stroke: th.equipment, width: 4 });
      c.line(v(at.x - L * 0.6, 1.5), v(seatFront.x, 1.5), { stroke: th.equipment, width: 3 });
      return;
    }
    case 'box': {
      c.to('back');
      const at = p.at ?? v(0, p.height ?? 45);
      const w = (p.length ?? 40) / 2;
      c.polyline([v(at.x - w, 0), v(at.x + w, 0), v(at.x + w, at.y), v(at.x - w, at.y)], { ...eq, width: 2.5 }, true);
      return;
    }
    case 'chair': {
      c.to('back');
      const at = p.at ?? v(0, p.height ?? 45);
      const w = (p.length ?? 40) / 2;
      roundedRect(c, v(at.x, at.y - 2.5), v(1, 0), w, 2.5, { ...eq, width: 2 });
      c.line(v(at.x - w + 3, at.y - 4), v(at.x - w + 3, 0), { stroke: th.equipment, width: 3 });
      c.line(v(at.x + w - 3, at.y - 4), v(at.x + w - 3, 0), { stroke: th.equipment, width: 3 });
      c.line(v(at.x - w + 2, at.y), v(at.x - w - 4, at.y + 42), { stroke: th.equipment, width: 4 });
      return;
    }
    case 'rack': {
      c.to('back');
      const at = p.at ?? v(-30, 0);
      const hook = p.height ?? 140;
      const top = Math.max(hook + 60, 210);
      c.line(v(at.x, 0), v(at.x, top), { stroke: th.equipment, width: 6, cap: 'butt' });
      c.line(v(at.x - 22, 0), v(at.x - 22, top), { stroke: th.equipment, width: 4, cap: 'butt', opacity: 0.6 });
      c.line(v(at.x - 22, top), v(at.x, top), { stroke: th.equipment, width: 4, opacity: 0.6 });
      c.polyline([v(at.x, hook), v(at.x + 9, hook), v(at.x + 9, hook + 6)], { stroke: th.equipment, width: 3.5 });
      c.line(v(at.x - 30, 1.5), v(at.x + 8, 1.5), { stroke: th.equipment, width: 3 });
      return;
    }
    case 'machine_seat': {
      c.to('back');
      const at = p.at ?? v(20, 45);
      const seatLen = p.length ?? 42;
      roundedRect(c, v(at.x - seatLen / 2, at.y - 4.5), v(1, 0), seatLen / 2, 4.5, { ...eq, width: 2.5 });
      const lean = p.angle ?? 10;
      if (lean >= 0) {
        const back = v(-Math.sin((lean * Math.PI) / 180), Math.cos((lean * Math.PI) / 180));
        const base = v(at.x - seatLen - 4.5, at.y + 2);
        roundedRect(c, add(base, mul(back, 34)), back, 34, 4.5, { ...eq, width: 2.5 });
      }
      const postX = at.x - seatLen / 2;
      c.line(v(postX, at.y - 9), v(postX, 0), { stroke: th.equipment, width: 6, cap: 'butt' });
      c.line(v(postX - 30, 1.5), v(postX + 30, 1.5), { stroke: th.equipment, width: 3 });
      return;
    }
    case 'machine_pad': {
      const at = attachPoint(sk, p);
      const { dir, half } = segmentDir(sk, p);
      const r = p.size ?? 6.5;
      // Pad rests on the front (anterior) side of the segment.
      const front = p.attach === 'fixed' ? v(0, 0) : perpCCW(dir);
      const center = p.attach === 'fixed' ? at : add(at, mul(front, half + r + 0.5));
      c.to('front');
      if (p.anchor) {
        // Lever arm runs on the outside of the near leg, from the pivot to the pad.
        c.line(p.anchor, center, { stroke: th.equipment, width: 4, halo: true });
        pulley(c, p.anchor, th);
      }
      c.circle(center, r, { fill: th.equipmentFill, stroke: th.equipment, width: 2.5, halo: true });
      return;
    }
    case 'machine_handle': {
      const at = attachPoint(sk, p);
      if (p.anchor) {
        c.to('back');
        c.line(p.anchor, at, { stroke: th.equipment, width: 5 });
        pulley(c, p.anchor, th);
      }
      c.to('mid');
      c.circle(at, 3, { fill: th.equipment });
      return;
    }
    case 'cable': {
      const at = attachPoint(sk, p);
      const anchor = p.anchor ?? add(at, v(60, 0));
      c.to('back');
      c.line(anchor, at, { stroke: th.equipment, width: 2 });
      pulley(c, anchor, th);
      c.to('front');
      c.circle(at, 3.5, { fill: 'none', stroke: th.equipment, width: 2.5 });
      return;
    }
    case 'weight_stack': {
      c.to('back');
      const at = p.at ?? v(-60, 0);
      const H = p.height ?? 120;
      c.polyline([v(at.x - 14, 0), v(at.x - 14, H), v(at.x + 14, H), v(at.x + 14, 0)], { stroke: th.equipment, width: 4 });
      for (let i = 0; i < 6; i++) {
        roundedRect(c, v(at.x, 4 + i * 6.5), v(1, 0), 10, 2.3, { fill: th.equipmentFill, stroke: th.equipment, width: 1.2 });
      }
      c.line(v(at.x, 40), v(at.x, H - 6), { stroke: th.equipment, width: 1.5 });
      pulley(c, v(at.x, H - 6), th);
      return;
    }
    case 'ankle_cuff': {
      c.to('front');
      const limb = p.attach === 'far_ankle' ? sk.far : sk.near;
      const across = perpCCW(norm(sub(limb.ankle, limb.knee)));
      roundedRect(c, attachPoint(sk, p), across, 7, 3.5, { fill: th.equipmentFill, stroke: th.equipment, width: 2 });
      return;
    }
    case 'mini_loop_band':
    case 'long_loop_band': {
      const at = attachPoint(sk, p);
      c.to('front');
      if (p.type === 'long_loop_band' || p.anchor) {
        const anchor = p.anchor ?? add(at, v(0, -40));
        c.line(at, anchor, { stroke: th.band, width: 3.5, halo: true });
        c.line(add(at, v(2.5, 0)), add(anchor, v(2.5, 0)), { stroke: th.band, width: 3.5 });
        return;
      }
      if (!side && p.attach === 'hands') {
        // Front view: a loop around both wrists, stretched between them.
        const l = sk.near.wrist;
        const r = sk.far.wrist;
        const d = v(r.x - l.x, r.y - l.y);
        const len = Math.hypot(d.x, d.y) || 1;
        roundedRect(c, avg(l, r), v(d.x / len, d.y / len), len / 2 + 3, 1.6, { fill: 'none', stroke: th.band, width: 2.5, halo: true });
        return;
      }
      if (!side) {
        // Front view: a loop around both legs.
        const l = p.attach === 'feet' ? sk.near.ankle : lerp(sk.near.hip, sk.near.knee, 0.8);
        const r = p.attach === 'feet' ? sk.far.ankle : lerp(sk.far.hip, sk.far.knee, 0.8);
        const mid = avg(l, r);
        const halfW = Math.abs(r.x - l.x) / 2 + 10;
        roundedRect(c, mid, v(1, 0), halfW, 4, { fill: 'none', stroke: th.band, width: 3.5, halo: true });
        return;
      }
      // Side view: a cuff wrapped around the limb (both legs overlap). When the legs
      // are apart (split stance, kickback), draw a cuff on each leg and the band
      // stretched between them instead of one cuff floating in the gap.
      const { dir, half } = segmentDir(sk, p);
      const cuff = { fill: th.band, stroke: th.band, width: 2.5, halo: true } as const;
      const legPoint = LEG_POINT[p.attach as keyof typeof LEG_POINT];
      if (legPoint) {
        const a = legPoint(sk.near);
        const b = legPoint(sk.far);
        if (Math.hypot(a.x - b.x, a.y - b.y) > 8) {
          const da = segmentDir(sk, { ...p, attach: NEAR_ATTACH[p.attach as keyof typeof NEAR_ATTACH] });
          const db = segmentDir(sk, { ...p, attach: FAR_ATTACH[p.attach as keyof typeof FAR_ATTACH] });
          const across = perpCCW(norm(sub(b, a)));
          c.line(add(a, mul(across, 2)), add(b, mul(across, 2)), { stroke: th.band, width: 3, halo: true });
          c.line(add(a, mul(across, -2)), add(b, mul(across, -2)), { stroke: th.band, width: 3 });
          roundedRect(c, a, da.dir, 3, da.half + 2.5, cuff);
          roundedRect(c, b, db.dir, 3, db.half + 2.5, cuff);
          return;
        }
      }
      roundedRect(c, at, dir, 3, half + 2.5, cuff);
      return;
    }
    case 'pullup_bar': {
      const at = attachPoint(sk, p);
      c.to('back');
      c.line(v(at.x - 40, 0), v(at.x - 40, at.y + 12), { stroke: th.equipment, width: 5, cap: 'butt' });
      c.line(v(at.x - 40, at.y + 10), at, { stroke: th.equipment, width: 4 });
      c.circle(at, 3.5, { fill: th.equipment });
      return;
    }
    case 'mat': {
      c.to('back');
      const at = p.at ?? v(0, 0);
      const L = p.length ?? 180;
      roundedRect(c, v(at.x, 1.5), v(1, 0), L / 2, 1.5, { fill: th.mat, stroke: th.mat, width: 2 });
      return;
    }
    case 'wall': {
      c.to('back');
      const at = p.at ?? v(60, 0);
      c.polyline([v(at.x, 0), v(at.x, 220), v(at.x + 10, 220), v(at.x + 10, 0)], { fill: th.equipmentFill, stroke: th.equipment, width: 2 }, true);
      return;
    }
  }
}
