import { describe, expect, it } from 'vitest';
import { POSE_PRESETS, STANDING } from '@reprhythm/contracts';
import type { Pose } from '@reprhythm/contracts';
import { formatIssues, validatePoseSet } from '../src/validate.js';

const set = (start: Pose, finish: Pose = start, extra: object = {}) => ({ schemaVersion: 1, start, finish, ...extra });
const curlTop: Pose = { ...STANDING, nearArm: { upper: 10, lower: 140 }, farArm: { upper: 10, lower: 140 } };

describe('validatePoseSet', () => {
  it('accepts a simple curl', () => {
    const r = validatePoseSet(set(STANDING, curlTop));
    expect(formatIssues(r.issues)).toBe('');
    expect(r.ok).toBe(true);
    expect(r.value?.view).toBe('side');
  });

  it('accepts every preset as a static pose', () => {
    for (const [name, p] of Object.entries(POSE_PRESETS)) {
      const hang = name === 'HANGING' ? { props: [{ type: 'pullup_bar', at: { x: 0, y: 225 } }] } : {};
      const r = validatePoseSet(set(p, p, hang));
      expect(r.issues.filter((i) => i.level === 'error'), name).toEqual([]);
    }
  });

  it('reports schema problems with paths', () => {
    const r = validatePoseSet({ schemaVersion: 2, start: STANDING });
    expect(r.ok).toBe(false);
    expect(r.issues.map((i) => i.path)).toEqual(expect.arrayContaining(['schemaVersion', 'finish']));
  });

  it('flags knee hyperextension beyond 10°', () => {
    const bad: Pose = { ...STANDING, nearLeg: { upper: 0, lower: 20 } };
    const r = validatePoseSet(set(STANDING, bad));
    expect(r.ok).toBe(false);
    expect(formatIssues(r.issues)).toMatch(/finish\.nearLeg: knee flexion .* = -20°/);
  });

  it('allows a slight (≤10°) knee hyperextension', () => {
    const ok: Pose = { ...STANDING, nearLeg: { upper: 0, lower: 8 } };
    expect(validatePoseSet(set(STANDING, ok)).ok).toBe(true);
  });

  it('flags elbow hyperextension, unless the arm is marked projected', () => {
    const bad: Pose = { ...STANDING, nearArm: { upper: 90, lower: 60 } };
    const r = validatePoseSet(set(STANDING, bad));
    expect(formatIssues(r.issues)).toMatch(/elbow flexion/);
    const proj: Pose = { ...STANDING, nearArm: { upper: 90, lower: 60, projected: true } };
    expect(validatePoseSet(set(STANDING, proj)).ok).toBe(true);
  });

  it('flags body parts below the floor', () => {
    const sunk: Pose = { ...STANDING, anchor: { joint: 'nearHeel', x: 0, y: -10 } };
    const r = validatePoseSet(set(sunk, sunk));
    expect(r.ok).toBe(false);
    expect(formatIssues(r.issues)).toMatch(/below the floor/);
  });

  it('warns when the figure floats without support', () => {
    const floating: Pose = { ...STANDING, anchor: { joint: 'nearHeel', x: 0, y: 30 } };
    const r = validatePoseSet(set(floating, curlTop));
    expect(r.ok).toBe(true);
    expect(r.issues.some((i) => i.level === 'warning' && /floats/.test(i.message))).toBe(true);
  });

  it('checks prop requirements', () => {
    const r = validatePoseSet(
      set(STANDING, curlTop, {
        props: [
          { type: 'cable', attach: 'hands' },
          { type: 'flat_bench', attach: 'fixed' },
          { type: 'mini_loop_band', attach: 'upper_back' },
        ],
      }),
    );
    const text = formatIssues(r.issues);
    expect(text).toMatch(/cable needs an "anchor"/);
    expect(text).toMatch(/flat_bench is fixed but has no "at"/);
    expect(text).toMatch(/mini_loop_band cannot attach to "upper_back"/);
  });

  it('validates front-view ranges', () => {
    const bad: Pose = { ...STANDING, nearLeg: { upper: 120, lower: 120 } };
    const r = validatePoseSet({ ...set(STANDING, bad), view: 'front' });
    expect(formatIssues(r.issues)).toMatch(/hip abduction/);
  });
});
