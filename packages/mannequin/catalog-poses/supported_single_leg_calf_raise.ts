/** Supported calf raise on level ground. The free leg stays off the floor. */
import { STANDING, type Pose, type PoseSet } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';

const wallX = 38;

function build(footAngle: number): Pose {
  const pose: Pose = {
    ...STANDING,
    anchor: { joint: 'nearToe', x: 0, y: 0 },
    nearLeg: { upper: 0, lower: 0, end: footAngle },
    farLeg: { upper: -9, lower: -48, end: 80 },
  };
  return { ...pose, nearArm: reachArm(pose, 'near', { x: wallX - 2, y: 125 }) };
}

const supportedSingleLegCalfRaise: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(90),
  finish: build(48),
  props: [{ type: 'wall', attach: 'fixed', at: { x: wallX, y: 0 } }],
  motionChecked: false,
  labels: { start: 'Heel down', finish: 'Rise' },
  depth: 0,
  motion: 'feet',
};

export default supportedSingleLegCalfRaise;
