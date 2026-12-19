/**
 * Smith machine squat. There is no Smith-machine prop: a rack upright drawn at the bar's x stands in for the
 * vertical rail (with its hook at the racked bar height), and the bar (end-on plate) rides on the upper back.
 * The feet are a little in front of the bar and the bar travels straight down the rail.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';
import { attachPoint } from '../src/props.js';

const BAR = { type: 'barbell', attach: 'upper_back' } as const;

function withHandsOnBar(p: Pose): Pose {
  const upper = -12 - p.torso;
  const arm = { upper, lower: upper + 187, projected: true };
  return { ...p, nearArm: arm, farArm: { ...arm } };
}

/** Shift the pose so the bar sits at x = railX (feet move with it). */
function onRail(p: Pose, railX: number): Pose {
  const bar = attachPoint(solvePose(p), { ...BAR });
  return { ...p, anchor: { ...p.anchor, x: p.anchor.x + railX - bar.x } };
}

const RAIL_X = 0;
const startRaw = withHandsOnBar({ ...STANDING, torso: 2, head: 0 });
const legs = { upper: 86, lower: -25, end: 90 };
const finishRaw = withHandsOnBar({ ...STANDING, torso: 30, head: 12, nearLeg: legs, farLeg: legs });
const start = onRail(startRaw, RAIL_X);
const finish = onRail(finishRaw, RAIL_X);
const rackedY = attachPoint(solvePose(start), { ...BAR }).y;

export const smithMachineSquat: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'rack', attach: 'fixed', at: { x: RAIL_X, y: 0 }, height: Math.round(rackedY) },
    { ...BAR },
  ],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Squat' },
  depth: 0,
  motion: 'auto',
};
export default smithMachineSquat;
