import type { PoseSet } from '@reprhythm/contracts';
import base from './long_band_pallof_press.js';
import type { Pose } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

function stagger(pose: Pose): Pose {
  const base = { ...pose, nearLeg: { upper: 20, lower: -17, end: 90 } };
  return { ...base, farLeg: reachLeg(base, 'far', { x: -19, y: 6 }, 90) };
}

export default {
  ...base,
  start: stagger(base.start),
  finish: stagger(base.finish),
  depth: 8,
  labels: { start: 'Stagger feet', finish: 'Press out' },
} satisfies PoseSet;
