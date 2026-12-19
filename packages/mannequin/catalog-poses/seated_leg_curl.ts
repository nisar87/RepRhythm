/** Seated leg curl: back on the pad, thigh pad locked on the thighs, knees at the pivot; legs nearly straight → heels pulled down and under the seat. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const SEAT_TOP = 56;
const pelvisY = SEAT_TOP + 8;
const HANDLE = { x: 14, y: SEAT_TOP + 2 };

const base: Pose = { ...SEATED, anchor: { joint: 'pelvis', x: 0, y: pelvisY }, torso: -10, head: -2 };
const arm = reachArm(base, 'near', HANDLE);

function build(nearLeg: Pose['nearLeg']): Pose {
  return { ...base, nearArm: arm, farArm: arm, nearLeg, farLeg: { ...nearLeg } };
}

// Shin: nearly straight out front → curled ~110° with heels under the seat.
const start = build({ upper: 92, lower: 80, end: 124 });
const finish = build({ upper: 92, lower: -22, end: 13 });
const knee = solvePose(start).near.knee;

export const seatedLegCurl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: -55, y: 0 }, height: 130 },
    { type: 'machine_seat', attach: 'fixed', at: { x: 38, y: SEAT_TOP }, length: 46, angle: 10 },
    { type: 'machine_pad', attach: 'thighs', at: { x: 6, y: 0 }, size: 6 },
    // Attached to the feet so the roller sits behind the heels (the renderer puts a 'feet' pad
    // on the heel side); foot angles + this small offset land it on the back of the lower shins.
    { type: 'machine_pad', attach: 'feet', at: { x: -2.8, y: -0.1 }, size: 6.5, anchor: knee },
    { type: 'machine_handle', attach: 'fixed', at: HANDLE },
  ],
  motionChecked: false,
  labels: { start: 'Legs out', finish: 'Curl' },
  depth: 0,
  motion: 'feet',
};
export default seatedLegCurl;
