/** Mini band standing kickback: hands on a chair back, slight lean, band around the ankles; feet together → working leg pushed straight back. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';

const CHAIR_TOP = { x: 52, y: 90 };

function build(kick: Pose['farLeg']): Pose {
  const p: Pose = {
    ...STANDING,
    torso: 18,
    head: 8,
    nearLeg: { upper: 8, lower: 0, end: 90 },
    farLeg: kick,
  };
  const arm = reachArm(p, 'near', { x: CHAIR_TOP.x - 2, y: CHAIR_TOP.y + 2 });
  return { ...p, nearArm: arm, farArm: arm };
}


export const standingKickback: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build({ upper: 8, lower: 0, end: 90 }),
  finish: build({ upper: -32, lower: -34, end: 60 }),
  props: [
    // Chair turned so its backrest is toward the figure (backrest drawn on the chair's −x side).
    { type: 'chair', attach: 'fixed', at: { x: CHAIR_TOP.x + 18, y: 46 }, length: 40 },
    { type: 'mini_loop_band', attach: 'ankles' },
  ],
  motionChecked: false,
  labels: { start: 'Feet together', finish: 'Kick back' },
  depth: 0,
  motion: 'feet',
};
export default standingKickback;
