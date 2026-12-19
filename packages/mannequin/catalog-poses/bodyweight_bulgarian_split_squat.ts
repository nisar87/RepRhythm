/** Bulgarian split squat: facing away from a chair, top of the back foot on the seat, hands on hips; tall → front thigh parallel, back knee near the floor. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const SEAT = 45;
const FRONT_ANKLE = { x: 25, y: 6 };
/** Top of the back foot (laces) resting on the front of the seat. */
const BACK_ANKLE = { x: -62, y: SEAT + 6 };

function build(pelvis: { x: number; y: number }, torso: number): Pose {
  const p: Pose = { ...STANDING, anchor: { joint: 'pelvis', ...pelvis }, torso, head: torso * 0.6 };
  const front = reachLeg(p, 'near', FRONT_ANKLE);
  const back0 = reachLeg(p, 'far', BACK_ANKLE);
  // Ankle pointed so the laces lie on the seat and the sole faces up.
  const back = { ...back0, end: back0.lower + 20 };
  const arm = reachArm(p, 'near', { x: pelvis.x + 4, y: pelvis.y + 9 });
  return { ...p, nearLeg: front, farLeg: back, nearArm: arm, farArm: arm };
}

export const bulgarianSplitSquat: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build({ x: -12, y: 82 }, 4),
  finish: build({ x: -14, y: 50 }, 14),
  props: [{ type: 'chair', attach: 'fixed', at: { x: -76, y: SEAT }, length: 40 }],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Lower' },
  depth: 0,
  motion: 'hips',
};
export default bulgarianSplitSquat;
