/** Hip hinge drill: standing a foot-length in front of a wall, hands on hips → hips pushed back to tap the wall, flat back, soft knees. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';
import { reachArm } from '../src/ik.js';

const WALL_FACE = -27;

/** Hands on the hip bones: grip a little in front of and above the pelvis, elbows back. */
function handsOnHips(p: Pose): Pose {
  const sk = solvePose(p);
  const fwd = { x: Math.cos((p.torso * Math.PI) / 180), y: -Math.sin((p.torso * Math.PI) / 180) };
  const up = { x: Math.sin((p.torso * Math.PI) / 180), y: Math.cos((p.torso * Math.PI) / 180) };
  const target = { x: sk.pelvis.x + fwd.x * 6 + up.x * 10, y: sk.pelvis.y + fwd.y * 6 + up.y * 10 };
  const arm = reachArm(p, 'near', target);
  return { ...p, nearArm: arm, farArm: arm };
}

const soft = { upper: 5, lower: -3, end: 90 };
const start = handsOnHips({ ...STANDING, torso: 0, head: 0, nearLeg: soft, farLeg: soft });
const bent = { upper: 36, lower: -6, end: 90 };
const finish = handsOnHips({ ...STANDING, torso: 55, head: 45, nearLeg: bent, farLeg: bent });

export const hipHingeDrill: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  // Wall behind the figure: the prop is drawn from `at.x` toward +x, so its face is at at.x + 10.
  props: [{ type: 'wall', attach: 'fixed', at: { x: WALL_FACE - 10, y: 0 } }],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Hips back' },
  depth: 0,
  motion: 'hips',
};
export default hipHingeDrill;
