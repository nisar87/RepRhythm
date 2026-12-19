/**
 * Machine rear delt fly (reverse pec deck): seated facing the pad, chest against it, arms straight forward
 * at shoulder height on the handles → arms swept back out to the sides, in line with the body, nearly straight.
 * Side view: arms out to the sides point toward/away from the viewer, so the finish is drawn as
 * projected arms swept back at shoulder height (same convention as the pec deck fly and band pull-apart).
 * The machine arms hang from a pivot above the shoulders; the chest pad is a fixed roller pad.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const SEAT_TOP = 48;
const base: Pose = { ...SEATED, anchor: { joint: 'pelvis', x: 0, y: SEAT_TOP + 8 }, torso: 4, head: 4 };
const leg = reachLeg(base, 'near', { x: 46, y: 6 });
const seated: Pose = { ...base, nearLeg: leg, farLeg: leg };
const sk = solvePose(seated);
const PIVOT = { x: sk.shoulder.x + 2, y: 196 };

const start: Pose = {
  ...seated,
  nearArm: { upper: 88, lower: 92 },
  farArm: { upper: 86, lower: 90 },
};
const finish: Pose = {
  ...seated,
  nearArm: { upper: -84, lower: -80, projected: true },
  farArm: { upper: -80, lower: -76, projected: true },
};

export const machineRearDeltFly: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'machine_seat', attach: 'fixed', at: { x: 18, y: SEAT_TOP }, length: 40, angle: -1 },
    { type: 'machine_pad', attach: 'fixed', at: { x: sk.shoulder.x + 21, y: sk.shoulder.y - 20 }, size: 8 },
    { type: 'machine_handle', attach: 'hands', anchor: PIVOT },
  ],
  motionChecked: false,
  labels: { start: 'Arms forward', finish: 'Sweep back' },
  depth: 0,
  motion: 'hands',
};
export default machineRearDeltFly;
