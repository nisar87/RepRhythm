/**
 * Pec deck fly: seated, back on the pad, arms spread wide at chest height → handles brought together in front of the chest.
 * Side view: the wide start shows the arms swung back (projected, elbows slightly bent) beside the body; the
 * finish shows them reaching forward at chest height. Machine arms hang from a pivot above the shoulders.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const SEAT_TOP = 48;
const PELVIS = { x: 0, y: SEAT_TOP + 8 };
const PIVOT = { x: -6, y: 200 };

const base: Pose = { ...SEATED, anchor: { joint: 'pelvis', ...PELVIS }, torso: -6, head: -2 };
const leg = reachLeg(base, 'near', { x: 52, y: 6 });
const seated: Pose = { ...base, nearLeg: leg, farLeg: leg };

export const pecDeck: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: { ...seated, nearArm: { upper: -80, lower: -70, projected: true }, farArm: { upper: -80, lower: -70, projected: true } },
  finish: { ...seated, nearArm: { upper: 80, lower: 92 }, farArm: { upper: 80, lower: 92 } },
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: -80, y: 0 }, height: 130 },
    { type: 'machine_seat', attach: 'fixed', at: { x: 30, y: SEAT_TOP }, length: 42, angle: 6 },
    { type: 'machine_handle', attach: 'hands', anchor: PIVOT },
  ],
  motionChecked: false,
  labels: { start: 'Arms wide', finish: 'Squeeze' },
  depth: 6,
  motion: 'hands',
};
export default pecDeck;
