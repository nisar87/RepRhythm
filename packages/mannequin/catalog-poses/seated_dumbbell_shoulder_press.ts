/** Seated dumbbell shoulder press: upright bench with back support; dumbbells at shoulder height, elbows under the wrists → pressed overhead. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const SEAT_TOP = 46;
const PELVIS = { x: 0, y: SEAT_TOP + 9 };

function build(arm: { upper: number; lower: number; projected?: boolean }): Pose {
  const p: Pose = { ...SEATED, anchor: { joint: 'pelvis', ...PELVIS }, torso: -6, head: -2 };
  const leg = reachLeg(p, 'near', { x: 50, y: 6 });
  return { ...p, nearLeg: leg, farLeg: leg, nearArm: arm, farArm: { ...arm } };
}

export const seatedDumbbellShoulderPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  // Arms out to the sides: in side view the elbow sits just under/in front of the shoulder, forearm vertical.
  start: build({ upper: 8, lower: 180, projected: true }),
  finish: build({ upper: 176, lower: 178 }),
  labels: { start: 'Shoulders', finish: 'Press' },
  depth: 6,
  motion: 'hands',
  props: [
    { type: 'incline_bench', attach: 'fixed', at: { x: -8, y: SEAT_TOP }, angle: 8, length: 85 },
    { type: 'dumbbell', attach: 'hands', angle: 90, size: 10 },
  ],
  motionChecked: false,
};
export default seatedDumbbellShoulderPress;
