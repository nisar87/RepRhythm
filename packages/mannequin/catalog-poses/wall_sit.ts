/** Wall sit: back flat on the wall, feet a step out; standing against the wall → sitting with thighs parallel, knees over ankles. Arms folded (hands off the thighs). */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

/** Wall face is just behind the back (torso half-thickness 11). */
const WALL_FACE = -12;
const ANKLE = { x: 44, y: 6 };
const arms = { upper: -5, lower: 135 };

function build(pelvisY: number): Pose {
  const p: Pose = { ...STANDING, anchor: { joint: 'pelvis', x: 0, y: pelvisY }, torso: 0, head: 3, nearArm: arms, farArm: arms };
  const leg = reachLeg(p, 'near', ANKLE);
  return { ...p, nearLeg: leg, farLeg: leg };
}

export const wallSit: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(80),
  finish: build(50),
  props: [{ type: 'wall', attach: 'fixed', at: { x: WALL_FACE - 10, y: 0 } }],
  motionChecked: false,
  labels: { start: 'Back on wall', finish: 'Sit & hold' },
  depth: 0,
  motion: 'hips',
};
export default wallSit;
