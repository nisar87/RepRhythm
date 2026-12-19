/**
 * Mini band seated hip abduction (front view): seated on the front of a chair, band just above the knees,
 * hands resting on the thighs, feet flat → knees pushed wide apart, feet staying put.
 * Thighs point at the viewer, so they are foreshortened (as in machine_hip_abduction).
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';

const PELVIS_Y = 60.5;
const SEAT_TOP = PELVIS_Y - 8;

/**
 * Thigh projected drop is kept equal (L·cos θ ≈ 10.8) in both frames so the knees stay at seat height;
 * the shin angles are picked so the feet barely move (front-view knee range ±40° limits how far the
 * knees can spread while the feet stay planted).
 */
function build(thigh: number, foreshorten: number, shin: number): Pose {
  const leg = { upper: thigh, lower: shin, foreshorten };
  const p: Pose = {
    ...STANDING,
    anchor: { joint: 'pelvis', x: 0, y: PELVIS_Y },
    torso: 0,
    nearLeg: leg,
    farLeg: { ...leg },
  };
  // Hands rest on the thighs just behind the knees.
  const sk = solvePose(p, { view: 'front' });
  const k = sk.near.knee;
  const upper = 12; // elbow slightly out from the side (near shoulder sits at x = −17)
  const elbow = { x: -17 - 30 * Math.sin((upper * Math.PI) / 180), y: sk.shoulder.y - 30 * Math.cos((upper * Math.PI) / 180) };
  const fx = k.x - elbow.x;
  const fy = k.y + 6 - elbow.y;
  // Front-view near arm: direction (−sin a, −cos a) → a = atan2(−x, −y).
  const lower = (Math.atan2(-fx, -fy) * 180) / Math.PI;
  const arm = { upper, lower: Math.round(lower * 10) / 10 };
  return { ...p, nearArm: arm, farArm: { ...arm } };
}

const start = build(-10, 0.25, 17);
const finish = build(45, 0.35, 7);

export const seatedHipAbduction: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'machine_seat', attach: 'fixed', at: { x: 24, y: SEAT_TOP }, length: 48, angle: -1 },
    { type: 'mini_loop_band', attach: 'knees' },
  ],
  motionChecked: false,
  labels: { start: 'Knees in', finish: 'Push out' },
  depth: 0,
  motion: 'knees',
};
export default seatedHipAbduction;
