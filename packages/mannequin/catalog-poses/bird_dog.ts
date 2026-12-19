/** Bird dog: on hands and knees, back flat → one arm reaching forward and the opposite leg reaching back, both level with the torso. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HANDS_AND_KNEES } from '@reprhythm/contracts';

const start: Pose = { ...HANDS_AND_KNEES };

// Arm and leg in line with the (nearly horizontal) back.
const t = HANDS_AND_KNEES.torso;
const finish: Pose = {
  ...HANDS_AND_KNEES,
  // Near arm reaches forward, level with the torso (thumb up, hand in line).
  nearArm: { upper: 180 - t - 2, lower: 180 - t - 2 },
  // Opposite (far) leg reaches straight back, level with the hips, toes pointed back.
  farLeg: { upper: -t - 2, lower: -t - 2, end: -t + 100 },
};

export const birdDog: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mat', attach: 'fixed', at: { x: 25, y: 0 }, length: 170 }],
  motionChecked: false,
  labels: { start: 'All fours', finish: 'Reach' },
  depth: 0,
  motion: 'none',
};
export default birdDog;
