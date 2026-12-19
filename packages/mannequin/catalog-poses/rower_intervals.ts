/**
 * Rowing machine: the catch (knees up, shins near vertical, arms straight to the handle) → the finish
 * (legs straight, slight lean back, handle at the lower ribs, elbows behind the body).
 * No rower prop exists: a long low box is the rail the seat slides on, a fixed machine_pad disc is the
 * flywheel housing and a cable runs from it to the handle in the hands.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const RAIL_TOP = 22;
const PELVIS_Y = RAIL_TOP + 11;
const ANKLE = { x: 35, y: 14 };
const FOOT_END = 122;
const FLYWHEEL = { x: 74, y: 40 };

function build(pelvisX: number, torso: number, head: number, grip: (sh: { x: number; y: number }, t: number) => { x: number; y: number }, armBend: 'natural' = 'natural'): Pose {
  const p: Pose = { ...SEATED, anchor: { joint: 'pelvis', x: pelvisX, y: PELVIS_Y }, torso, head };
  const leg = reachLeg(p, 'near', ANKLE, FOOT_END);
  const withLegs: Pose = { ...p, nearLeg: leg, farLeg: leg };
  const sh = solvePose(withLegs).shoulder;
  const arm = reachArm(withLegs, 'near', grip(sh, torso), armBend);
  return { ...withLegs, nearArm: arm, farArm: arm };
}

// Catch: arms straight, reaching forward past the knees.
const start = build(0, 22, 28, (sh) => ({ x: sh.x + 57, y: sh.y - 24 }));

// Finish: handle drawn to the lower ribs, just in front of the torso.
const finish = build(-50, -22, -14, (sh, t) => {
  const r = (t * Math.PI) / 180;
  // 20 units down the torso from the shoulder, 15 in front of it.
  return { x: sh.x - Math.sin(r) * 20 + Math.cos(r) * 15, y: sh.y - Math.cos(r) * 20 - Math.sin(r) * 15 };
});

export const rowerIntervals: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'box', attach: 'fixed', at: { x: -30, y: RAIL_TOP }, length: 116 },
    { type: 'machine_pad', attach: 'fixed', at: FLYWHEEL, size: 13 },
    { type: 'cable', attach: 'hands', anchor: FLYWHEEL },
  ],
  motionChecked: false,
  labels: { start: 'Catch', finish: 'Finish' },
  depth: 5,
  motion: 'hips',
};
export default rowerIntervals;
