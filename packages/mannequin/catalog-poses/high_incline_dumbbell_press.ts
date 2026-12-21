/** High-incline dumbbell press: sitting back on a ~60° bench, feet flat; dumbbells beside the shoulders (neutral grip) → pressed up and slightly back over the upper chest. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const SEAT_TOP = 46;
const TORSO = -30; // backrest ~60° above horizontal
const PELVIS = { x: 0, y: SEAT_TOP + 9 };
const rad = (d: number) => (d * Math.PI) / 180;
const SH = { x: PELVIS.x + 52 * Math.sin(rad(TORSO)), y: PELVIS.y + 52 * Math.cos(rad(TORSO)) };

function build(grip: { x: number; y: number }): Pose {
  const p: Pose = { ...SEATED, anchor: { joint: 'pelvis', ...PELVIS }, torso: TORSO, head: -20 };
  const leg = reachLeg(p, 'near', { x: 56, y: 6 });
  const withLegs: Pose = { ...p, nearLeg: leg, farLeg: leg };
  const arm = reachArm(withLegs, 'near', grip);
  return { ...withLegs, nearArm: arm, farArm: arm };
}

export const highInclineDumbbellPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  // Dumbbells at the front of the shoulders, elbows under and slightly in front.
  start: build({ x: SH.x + 16, y: SH.y + 6 }),
  // Arms straight, finishing roughly vertical: up and slightly back relative to the reclined torso.
  finish: build({ x: SH.x + 8, y: SH.y + 63 }),
  labels: { start: 'Shoulders', finish: 'Press' },
  depth: 8,
  motion: 'hands',
  props: [
    { type: 'incline_bench', attach: 'fixed', at: { x: -6, y: SEAT_TOP }, angle: 30, length: 85 },
    { type: 'dumbbell', attach: 'hands', angle: 90, size: 10 },
  ],
  motionChecked: false,
};
export default highInclineDumbbellPress;
