/**
 * Elliptical: upright on the pedals, one foot forward, hands on the moving handles → pedals swapped
 * mid-stride, other foot forward, arms pushing and pulling in opposition.
 * No elliptical prop exists: machine_handle bars draw the frame — a rear flywheel disc (machine_pad), two
 * pedal arms from it to the two pedal spots (feet swap between them), and two moving handles on a front pivot.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const PELVIS = { x: 0, y: 112 };
const FLYWHEEL = { x: -58, y: 30 };
const PIVOT = { x: 58, y: 60 };
const BASE_FRONT = { x: 64, y: 3 };
const FRONT_ANKLE = { x: 22, y: 34 };
const BACK_ANKLE = { x: -20, y: 28 };
const GRIP_FWD = { x: 40, y: 118 };
const GRIP_BACK = { x: 16, y: 112 };
// Pedal platform spot under each foot (mid-foot, sole level).
const pedalUnder = (a: { x: number; y: number }) => ({ x: a.x + 6, y: a.y - 7 });

function build(nearForward: boolean): Pose {
  const p: Pose = { ...STANDING, anchor: { joint: 'pelvis', ...PELVIS }, torso: 3, head: 2 };
  const fwdLeg = reachLeg(p, 'near', FRONT_ANKLE, 92);
  const backLeg = reachLeg(p, 'near', BACK_ANKLE, 84);
  const pushArm = reachArm(p, 'near', GRIP_FWD);
  const pullArm = reachArm(p, 'near', GRIP_BACK);
  return nearForward
    ? { ...p, nearLeg: fwdLeg, farLeg: backLeg, nearArm: pullArm, farArm: pushArm }
    : { ...p, nearLeg: backLeg, farLeg: fwdLeg, nearArm: pushArm, farArm: pullArm };
}

export const ellipticalSteady: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(true),
  finish: build(false),
  props: [
    { type: 'machine_handle', attach: 'fixed', at: BASE_FRONT, anchor: PIVOT },
    { type: 'machine_handle', attach: 'fixed', at: { x: BASE_FRONT.x, y: 3 }, anchor: { x: FLYWHEEL.x, y: 3 } },
    { type: 'machine_pad', attach: 'fixed', at: FLYWHEEL, size: 16 },
    { type: 'machine_handle', attach: 'fixed', at: pedalUnder(FRONT_ANKLE), anchor: FLYWHEEL },
    { type: 'machine_handle', attach: 'fixed', at: pedalUnder(BACK_ANKLE), anchor: FLYWHEEL },
    { type: 'machine_handle', attach: 'near_hand', anchor: PIVOT },
    { type: 'machine_handle', attach: 'far_hand', anchor: PIVOT },
  ],
  motionChecked: false,
  labels: { start: 'Stride', finish: 'Switch' },
  depth: 6,
  motion: 'feet',
};
export default ellipticalSteady;
