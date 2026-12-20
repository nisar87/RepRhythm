import { describe, expect, it } from 'vitest';
import { HANDS_AND_KNEES, HOOK_LYING, LYING_PRONE, LYING_SUPINE, SEATED, SEGMENT, STANDING } from '@reprhythm/contracts';
import type { Pose } from '@reprhythm/contracts';
import { dist, jointPoint, limbDir, lowestPoint, solvePose, torsoDir } from '../src/kinematics.js';
import { interpolatePose } from '../src/interpolate.js';
import { reachArm, reachLeg } from '../src/ik.js';

const close = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('angle conventions', () => {
  it('limbs: 0 = down, 90 = forward, 180 = up', () => {
    close(limbDir(0).x, 0);
    close(limbDir(0).y, -1);
    close(limbDir(90).x, 1);
    close(limbDir(180).y, 1);
    close(limbDir(-90).x, -1);
  });
  it('torso: 0 = up, positive leans forward', () => {
    close(torsoDir(0).y, 1);
    close(torsoDir(90).x, 1);
    close(torsoDir(-90).x, -1);
  });
});

describe('forward kinematics', () => {
  it('standing figure is 180 tall with the heel on the origin', () => {
    const sk = solvePose(STANDING);
    close(sk.near.heel.x, 0);
    close(sk.near.heel.y, 0);
    close(sk.pelvis.y, SEGMENT.ankleHeight + SEGMENT.thigh + SEGMENT.shin);
    close(sk.shoulder.y, 146);
    close(sk.head.y + SEGMENT.headRadius, 180);
    expect(sk.near.toe.x).toBeGreaterThan(sk.near.heel.x); // faces +x
    close(lowestPoint(sk).y, 0);
  });

  it('keeps segment lengths fixed for any angles', () => {
    const pose: Pose = {
      anchor: { joint: 'pelvis', x: 3, y: 70 },
      torso: 33,
      nearArm: { upper: 120, lower: 160 },
      farArm: { upper: -40, lower: 10 },
      nearLeg: { upper: 75, lower: -20 },
      farLeg: { upper: -10, lower: -50 },
    };
    const sk = solvePose(pose);
    for (const s of [sk.near, sk.far]) {
      close(dist(s.hip, s.knee), SEGMENT.thigh);
      close(dist(s.knee, s.ankle), SEGMENT.shin);
      close(dist(s.shoulder, s.elbow), SEGMENT.upperArm);
      close(dist(s.elbow, s.wrist), SEGMENT.forearm);
    }
    close(dist(sk.pelvis, sk.shoulder), SEGMENT.torso);
  });

  it('raises the shoulders and hands during a shrug while the head and feet stay fixed', () => {
    const raised = { ...STANDING, shoulderLift: 8 };
    const start = solvePose(STANDING, { view: 'front' });
    const finish = solvePose(raised, { view: 'front' });
    close(finish.near.shoulder.y - start.near.shoulder.y, 8);
    close(finish.far.grip.y - start.far.grip.y, 8);
    close(finish.head.y, start.head.y);
    close(finish.near.heel.y, start.near.heel.y);
    close(interpolatePose(STANDING, raised, 0.5).shoulderLift!, 4);
  });

  it('pins the anchor joint where requested', () => {
    for (const joint of ['pelvis', 'nearGrip', 'farToe', 'shoulder', 'nearKnee'] as const) {
      const sk = solvePose({ ...STANDING, anchor: { joint, x: 12, y: 34 } });
      const p = jointPoint(sk, joint);
      close(p.x, 12);
      close(p.y, 34);
    }
  });

  it('seated thigh is horizontal and forward', () => {
    const sk = solvePose(SEATED);
    close(sk.near.knee.y, sk.pelvis.y);
    close(sk.near.knee.x, sk.pelvis.x + SEGMENT.thigh);
  });

  it('auto ground puts the lowest point on the floor', () => {
    const sk = solvePose({ ...STANDING, anchor: { joint: 'pelvis', x: 0, y: 300 } }, { ground: 'auto' });
    close(lowestPoint(sk).y, 0);
  });

  it('presets rest on the floor without sinking into it', () => {
    for (const p of [STANDING, SEATED, LYING_SUPINE, HOOK_LYING, LYING_PRONE, HANDS_AND_KNEES]) {
      const low = lowestPoint(solvePose(p)).y;
      expect(low).toBeGreaterThan(-1.5);
    }
  });

  it('supine head is behind the hips and prone head is in front', () => {
    expect(solvePose(LYING_SUPINE).head.x).toBeLessThan(0);
    expect(solvePose(LYING_PRONE).head.x).toBeGreaterThan(0);
  });

  it('front view spreads hips and shoulders across x', () => {
    const sk = solvePose(STANDING, { view: 'front' });
    expect(sk.near.hip.x).toBeLessThan(sk.far.hip.x);
    expect(sk.near.shoulder.x).toBeLessThan(sk.far.shoulder.x);
  });
});

describe('interpolatePose', () => {
  const a = STANDING;
  const b: Pose = { ...STANDING, nearArm: { upper: 0, lower: 140 }, torso: 20 };
  it('returns the endpoints at t = 0 and 1', () => {
    expect(interpolatePose(a, b, 0).nearArm.lower).toBe(0);
    expect(interpolatePose(a, b, 1).nearArm.lower).toBe(140);
    expect(interpolatePose(a, b, 0.5).torso).toBe(10);
  });
  it('converts a different anchor joint to the first pose’s joint', () => {
    const c: Pose = { ...b, anchor: { joint: 'pelvis', x: 0, y: 94 } };
    const mid = interpolatePose(a, c, 1);
    expect(mid.anchor.joint).toBe('nearHeel');
    const heel = jointPoint(solvePose(c), 'nearHeel');
    close(mid.anchor.x, heel.x);
    close(mid.anchor.y, heel.y);
  });
});

describe('IK helpers', () => {
  it('reachArm puts the grip on the target', () => {
    const target = { x: 40, y: 100 };
    const arm = reachArm(STANDING, 'near', target);
    const sk = solvePose({ ...STANDING, nearArm: arm });
    expect(dist(sk.near.grip, target)).toBeLessThan(0.3);
    expect(arm.lower - arm.upper).toBeGreaterThanOrEqual(0); // natural elbow bend
  });
  it('reachLeg puts the ankle on the target with the knee bending forward', () => {
    const target = { x: 60, y: 6 };
    const leg = reachLeg(HOOK_LYING, 'near', target);
    const sk = solvePose({ ...HOOK_LYING, nearLeg: leg });
    expect(dist(sk.near.ankle, target)).toBeLessThan(0.3);
    expect(leg.upper - leg.lower).toBeGreaterThan(0);
  });
  it('throws for unreachable targets', () => {
    expect(() => reachArm(STANDING, 'near', { x: 500, y: 0 })).toThrow(/out of reach/);
  });
});
