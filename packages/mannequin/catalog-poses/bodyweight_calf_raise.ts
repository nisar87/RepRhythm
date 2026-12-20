/** Bodyweight calf raise on level ground, with both feet sharing the load. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

function build(footEnd: number): Pose {
  const leg = { upper: 0, lower: 0, end: footEnd };
  return { ...STANDING, anchor: { joint: 'nearToe', x: 0, y: 0 }, nearLeg: leg, farLeg: leg };
}

export const calfRaise: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(90),
  finish: build(48),
  props: [],
  motionChecked: false,
  labels: { start: 'Heels down', finish: 'Rise' },
  depth: 0,
  motion: 'feet',
};
export default calfRaise;
