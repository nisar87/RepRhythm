/** Goblet squat: one dumbbell held vertically against the upper chest with both hands; standing → deep squat, torso upright, heels flat. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';
import { reachArm } from '../src/ik.js';

/** Both hands cupping the dumbbell in front of the upper chest, elbows down. */
function goblet(p: Pose): Pose {
  const sk = solvePose(p);
  const r = (p.torso * Math.PI) / 180;
  const fwd = { x: Math.cos(r), y: -Math.sin(r) };
  const up = { x: Math.sin(r), y: Math.cos(r) };
  const target = { x: sk.shoulder.x + fwd.x * 19 - up.x * 7, y: sk.shoulder.y + fwd.y * 19 - up.y * 7 };
  const arm = reachArm(p, 'near', target);
  return { ...p, nearArm: arm, farArm: arm };
}

const start = goblet({ ...STANDING, torso: 2, head: 0 });
const deep = { upper: 95, lower: -38, end: 90 };
const finish = goblet({ ...STANDING, torso: 30, head: 12, nearLeg: deep, farLeg: deep });

export const gobletSquat: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'dumbbell', attach: 'hands', angle: 0, size: 11 }],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Squat' },
  depth: 0,
  motion: 'hips',
};
export default gobletSquat;
