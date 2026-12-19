/** Step jack (front view): standing, feet together, arms down → one foot stepped out wide and both arms raised overhead in a V. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

/** The foot that stays in place is pinned so the frames line up. */
const anchor = { joint: 'farHeel', x: 12, y: 0 } as const;

const start: Pose = {
  ...STANDING,
  anchor,
  nearArm: { upper: 6, lower: 4 },
  farArm: { upper: 6, lower: 4 },
  nearLeg: { upper: 1, lower: 1 },
  farLeg: { upper: 1, lower: 1 },
};

const finish: Pose = {
  ...STANDING,
  anchor,
  // Arms swept overhead into a V.
  nearArm: { upper: 150, lower: 152 },
  farArm: { upper: 150, lower: 152 },
  // Near foot steps out wide; the body shifts over it while the far foot stays put (both feet on the floor).
  nearLeg: { upper: 17, lower: 17 },
  farLeg: { upper: -7, lower: -7 },
};

export const stepJack: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [],
  motionChecked: false,
  labels: { start: 'Feet together', finish: 'Step out' },
  depth: 0,
  motion: 'hands',
};
export default stepJack;
