/** Standing dumbbell shoulder press: standing tall, feet hip-width, dumbbells at shoulder height with elbows under the wrists → pressed overhead. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const base: Pose = { ...STANDING, torso: 0, head: 0 };

function build(arm: { upper: number; lower: number; projected?: boolean }): Pose {
  return { ...base, nearArm: arm, farArm: { ...arm } };
}

export const standingDumbbellShoulderPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  // Arms out to the sides: in side view the elbow sits just under/in front of the shoulder, forearm vertical.
  start: build({ upper: 8, lower: 180, projected: true }),
  finish: build({ upper: 176, lower: 178 }),
  props: [{ type: 'dumbbell', attach: 'hands', angle: 90, size: 10 }],
  motionChecked: false,
  labels: { start: 'Shoulders', finish: 'Press' },
  depth: 6,
  motion: 'hands',
};
export default standingDumbbellShoulderPress;
