/** Bodyweight reverse lunge: standing tall, hands on hips → one foot stepped back, both knees ~90°, back knee just above the floor. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';


const standing: Pose = { ...STANDING, torso: 1 };
const startArm = reachArm(standing, 'near', { x: 9, y: 103 });
const start: Pose = { ...standing, nearArm: startArm, farArm: startArm };

const finish: Pose = (() => {
  const pelvis = { x: -28, y: 52 };
  const p: Pose = { ...STANDING, anchor: { joint: 'pelvis', ...pelvis }, torso: 3, head: 3 };
  const front = reachLeg(p, 'near', { x: 5, y: 6 });
  const back0 = reachLeg(p, 'far', { x: -78, y: 19 });
  // On the ball of the back foot, toes bent.
  const back = { ...back0, end: Math.min(40, back0.lower + 125) };
  const arm = reachArm(p, 'near', { x: pelvis.x + 4, y: pelvis.y + 9 });
  return { ...p, nearLeg: front, farLeg: back, nearArm: arm, farArm: arm };
})();

export const reverseLunge: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Step back' },
  depth: 0,
  motion: 'hips',
};
export default reverseLunge;
