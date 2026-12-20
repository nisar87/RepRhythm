/**
 * Cable standing hip abduction (front view): standing side-on to a low cable stack (on the
 * viewer's right), far hand on the frame; the outside (near) leg goes from crossed slightly in
 * front of the standing leg → out to the side ~35°, cable from the low pulley to a cuff on
 * the working ankle (near_ankle).
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';

const FAR_ARM = { upper: 48, lower: 20 };

function build(nearLeg: Pose['nearLeg']): Pose {
  return {
    ...STANDING,
    anchor: { joint: 'farHeel', x: 0, y: 0 },
    torso: 0,
    nearArm: { upper: 6, lower: 4 },
    farArm: FAR_ARM,
    farLeg: { upper: 0, lower: 0 },
    nearLeg,
  };
}

const start = build({ upper: -10, lower: -10 });
const finish = build({ upper: 34, lower: 34 });
const grip = solvePose(start, { view: 'front' }).far.grip;
const STACK_X = grip.x + 15;

export const cableStandingHipAbduction: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: STACK_X, y: 0 }, height: 150 },
    { type: 'ankle_cuff', attach: 'near_ankle' },
    { type: 'cable', attach: 'near_ankle', anchor: { x: STACK_X - 8, y: 8 } },
    { type: 'machine_handle', attach: 'fixed', at: grip },
  ],
  motionChecked: false,
  labels: { start: 'Legs crossed', finish: 'Lift out' },
  depth: 0,
  motion: 'feet',
};
export default cableStandingHipAbduction;
