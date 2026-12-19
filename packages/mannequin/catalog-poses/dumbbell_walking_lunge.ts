/**
 * Dumbbell walking lunge: standing with feet together, a dumbbell in each hand → long step forward, front shin
 * near vertical and thigh about parallel, back knee just above the floor. The back (far) foot stays where it
 * stood (anchored at its toe); the near foot travels forward.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const arms = { upper: 2, lower: 2 };
const BACK_TOE = { joint: 'farToe', x: 24, y: 0 } as const;
const start: Pose = { ...STANDING, anchor: BACK_TOE, torso: 0, head: 0, nearArm: arms, farArm: arms };

// Back leg first (anchored), then the front leg reaches its long step.
const backLeg = { upper: -6, lower: -88, end: 30 };
const lungeBase: Pose = { ...start, torso: 3, farLeg: backLeg, nearLeg: { upper: 88, lower: 0, end: 90 } };
const front = reachLeg(lungeBase, 'near', { x: 92, y: 6 });
const finish: Pose = { ...lungeBase, nearLeg: front };

export const walkingLunge: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'dumbbell', attach: 'hands' }],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Step forward' },
  depth: 0,
  motion: 'feet',
};
export default walkingLunge;
