/** Dumbbell floor press: hook-lying on a mat; upper arms resting on the floor, forearms vertical → pressed up over the chest. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HOOK_LYING } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const SHOULDER = { x: 0, y: 11 };
const ANKLE = { x: 95, y: 6 };

function base(): Pose {
  const p: Pose = { ...HOOK_LYING, anchor: { joint: 'shoulder', ...SHOULDER }, torso: -90, head: -86 };
  const leg = reachLeg(p, 'near', ANKLE);
  return { ...p, nearLeg: leg, farLeg: leg };
}

// Upper arm lies on the floor angled ~45° out from the body, so in side view it
// reads shorter and points toward the hips; forearm vertical, dumbbell over the elbow.
function lowered(): Pose {
  const arm = { upper: 97, lower: 180, foreshorten: 0.75 };
  return { ...base(), nearArm: arm, farArm: arm };
}

function pressed(): Pose {
  const p = base();
  const arm = reachArm(p, 'near', { x: 8, y: SHOULDER.y + 63 });
  return { ...p, nearArm: arm, farArm: arm };
}

export const floorPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: lowered(),
  finish: pressed(),
  labels: { start: 'Elbows down', finish: 'Press' },
  depth: 8,
  motion: 'hands',
  props: [
    { type: 'mat', attach: 'fixed', at: { x: 45, y: 0 }, length: 190 },
    { type: 'dumbbell', attach: 'hands', angle: 90, size: 11 },
  ],
  motionChecked: false,
};
export default floorPress;
