/** Mini band hip thrust: shoulder blades on a sofa edge, band above the knees; hips near the floor → tabletop with shins vertical, chin tucked. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HOOK_LYING } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const SOFA = 40;
/** Shoulder blades rest on the front edge of the sofa seat. */
const SHOULDER = { x: 0, y: SOFA + 10 };
const ANKLE = { x: 94, y: 6 };

function build(torso: number, head: number): Pose {
  const p: Pose = { ...HOOK_LYING, anchor: { joint: 'shoulder', ...SHOULDER }, torso, head };
  const leg = reachLeg(p, 'near', ANKLE);
  const p2: Pose = { ...p, nearLeg: leg, farLeg: leg };
  // Hands rest lightly on the hip bones.
  const sk = { x: SHOULDER.x + 52 * Math.sin((-torso * Math.PI) / 180), y: SHOULDER.y - 52 * Math.cos((torso * Math.PI) / 180) };
  // Elbows flare out to the sides, so with the torso flat the arm reads as a projected arm (elbow up).
  const arm = reachArm(p2, 'near', { x: sk.x - 6, y: sk.y + 10 }, torso < -70 ? 'projected' : 'natural');
  return { ...p2, nearArm: arm, farArm: arm };
}

export const miniBandHipThrust: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(-46, -20),
  finish: build(-90, -58),
  props: [
    { type: 'flat_bench', attach: 'fixed', at: { x: -52, y: SOFA }, length: 104 },
    { type: 'mini_loop_band', attach: 'knees' },
  ],
  motionChecked: false,
  labels: { start: 'Hips down', finish: 'Thrust' },
  depth: 7,
  motion: 'hips',
};
export default miniBandHipThrust;
