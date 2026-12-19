/**
 * Cable pull-through: facing away from a low pulley, feet wide, rope held in both hands between the legs.
 * Hinged (hips back, flat back, hands back between the knees) → standing tall, hips locked, rope in front of
 * the hips with the cable running back between the legs to the low pulley.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';

const PULLEY = { x: -78, y: 12 };

const hingedLegs = { upper: 30, lower: -6, end: 90 };
const hingeBase: Pose = { ...STANDING, torso: 75, head: 60, nearLeg: hingedLegs, farLeg: hingedLegs };
const hingeArm = reachArm(hingeBase, 'near', { x: 4, y: 50 });
const start: Pose = { ...hingeBase, nearArm: hingeArm, farArm: hingeArm };

const standBase: Pose = { ...STANDING, torso: 0, head: 0 };
const standArm = reachArm(standBase, 'near', { x: 13, y: 84 });
const finish: Pose = { ...standBase, nearArm: standArm, farArm: standArm };

export const cablePullThrough: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: PULLEY.x - 16, y: 0 }, height: 120 },
    { type: 'cable', attach: 'hands', anchor: PULLEY },
  ],
  motionChecked: false,
  labels: { start: 'Hinge', finish: 'Hips through' },
  depth: 0,
  motion: 'hips',
};
export default cablePullThrough;
