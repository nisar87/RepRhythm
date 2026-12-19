/**
 * Stair climber: upright, one foot on a higher step and the other on a lower step, hands resting on the
 * rails → stepped up, the lead leg straight and the back knee rising toward the next step.
 * No stair-climber prop exists: three boxes form the staircase and a machine_handle bar is the side rail.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const STEP = 22;
const W = 40;
// Step k spans x = [-50 + k·W, -10 + k·W], top at y = (k + 1)·STEP.
const stepTop = (k: number) => (k + 1) * STEP;
const ANKLE_UP = 6;
const RAIL_BACK = { x: -40, y: 104 };
const RAIL_SLOPE = STEP / W;
const railY = (x: number) => RAIL_BACK.y + (x - RAIL_BACK.x) * RAIL_SLOPE;

function build(pelvis: { x: number; y: number }, torso: number, near: { x: number; y: number }, far: { x: number; y: number }, farEnd: number, handX: number): Pose {
  const p: Pose = { ...STANDING, anchor: { joint: 'pelvis', ...pelvis }, torso, head: torso - 2 };
  const nearLeg = reachLeg(p, 'near', near, 90);
  const farLeg = reachLeg(p, 'far', far, farEnd);
  const arm = reachArm(p, 'near', { x: handX, y: railY(handX) });
  return { ...p, nearLeg, farLeg, nearArm: arm, farArm: arm };
}

// Near foot on the middle step, far foot on the bottom step.
const start = build({ x: -14, y: 109 }, 6, { x: 0, y: stepTop(1) + ANKLE_UP }, { x: -36, y: stepTop(0) + ANKLE_UP }, 90, 8);
// Pushed up onto the middle step; far knee driving up toward the top step.
const finish = build({ x: -4, y: 132 }, 6, { x: 0, y: stepTop(1) + ANKLE_UP }, { x: 32, y: stepTop(2) + 18 }, 100, 18);

export const stairClimber: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'box', attach: 'fixed', at: { x: -30, y: stepTop(0) }, length: W },
    { type: 'box', attach: 'fixed', at: { x: 10, y: stepTop(1) }, length: W },
    { type: 'box', attach: 'fixed', at: { x: 50, y: stepTop(2) }, length: W },
    { type: 'machine_handle', attach: 'fixed', at: { x: 50, y: railY(50) }, anchor: RAIL_BACK },
  ],
  motionChecked: false,
  labels: { start: 'Step', finish: 'Step up' },
  depth: 6,
  motion: 'knees',
};
export default stairClimber;
