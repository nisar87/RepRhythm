/**
 * Incline treadmill walk: walking upright on an inclined belt, arms swinging, heel strike → opposite stride.
 * No treadmill prop exists: a machine_handle bar drawn from the rear roller to the front roller is the
 * inclined belt (incline exaggerated a little so it reads), a second one is the console upright and a third the side handrail (hands stay free of it).
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const INCLINE = 8; // degrees, a bit steeper than real (5–12 %) so the slope is visible
const REAR = { x: -62, y: 8 };
const LEN = 150;
const slope = Math.tan((INCLINE * Math.PI) / 180);
const FRONT = { x: REAR.x + LEN, y: REAR.y + LEN * slope };
const beltY = (x: number) => REAR.y + (x - REAR.x) * slope;
const CONSOLE = { x: FRONT.x - 4, y: 122 };
const RAIL_END = { x: 50, y: 106 };
const PELVIS = { x: 0, y: 106 };

const swingFwd = { upper: 22, lower: 42 };
const swingBack = { upper: -22, lower: -12 };

function build(nearForward: boolean): Pose {
  const p: Pose = { ...STANDING, anchor: { joint: 'pelvis', ...PELVIS }, torso: 4, head: 2 };
  const fwd = reachLeg(p, 'near', { x: 26, y: beltY(26) + 7 }, 108);
  const back = reachLeg(p, 'near', { x: -24, y: beltY(-24) + 13 }, 52);
  return nearForward
    ? { ...p, nearLeg: fwd, farLeg: back, nearArm: swingBack, farArm: swingFwd }
    : { ...p, nearLeg: back, farLeg: fwd, nearArm: swingFwd, farArm: swingBack };
}

export const treadmillInclineWalk: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(true),
  finish: build(false),
  props: [
    { type: 'machine_handle', attach: 'fixed', at: FRONT, anchor: REAR },
    { type: 'machine_handle', attach: 'fixed', at: CONSOLE, anchor: FRONT },
    { type: 'machine_handle', attach: 'fixed', at: RAIL_END, anchor: CONSOLE },
  ],
  motionChecked: false,
  labels: { start: 'Heel strike', finish: 'Next stride' },
  depth: 6,
  motion: 'feet',
};
export default treadmillInclineWalk;
