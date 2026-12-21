/** Seated dumbbell calf raise: sitting on a chair, knees bent ~90°, a dumbbell held across the thighs just above the knees, balls of the feet on a low step; heels dropped → raised high on the balls of the feet. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const SEAT_TOP = 46;
const PELVIS = { x: 0, y: SEAT_TOP + 8 };
const STEP_TOP = 12;
const TOE = { x: 52, y: STEP_TOP };

const rad = (d: number) => (d * Math.PI) / 180;
const limbDir = (d: number) => ({ x: Math.sin(rad(d)), y: -Math.cos(rad(d)) });

function build(foot: number): Pose {
  // Toes stay on the step edge: work back from the toe to the ankle for this foot angle.
  const fd = limbDir(foot);
  const fu = limbDir(foot + 90);
  const ankle = { x: TOE.x - 19 * fd.x + 6 * fu.x, y: TOE.y - 19 * fd.y + 6 * fu.y };
  const p: Pose = { ...SEATED, anchor: { joint: 'pelvis', ...PELVIS }, torso: 6, head: 8 };
  const leg = reachLeg(p, 'near', ankle, foot);
  const withLegs: Pose = { ...p, nearLeg: leg, farLeg: { ...leg } };
  // Both hands hold the dumbbell on top of the thighs just behind the knees.
  const knee = solvePose(withLegs).near.knee;
  const arm = reachArm(withLegs, 'near', { x: knee.x - 10, y: knee.y + 8 }, 'natural', true);
  return { ...withLegs, nearArm: arm, farArm: arm };
}

export const seatedDumbbellCalfRaise: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(106),
  finish: build(76),
  props: [
    { type: 'chair', attach: 'fixed', at: { x: -4, y: SEAT_TOP }, length: 40 },
    { type: 'box', attach: 'fixed', at: { x: TOE.x + 2, y: STEP_TOP }, length: 22 },
    { type: 'dumbbell', attach: 'near_hand', angle: 90, size: 9 },
  ],
  motionChecked: false,
  labels: { start: 'Heels down', finish: 'Rise' },
  depth: 4,
  motion: 'knees',
};
export default seatedDumbbellCalfRaise;
