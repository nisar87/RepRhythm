/** Incline dumbbell press: reclined on a ~30° bench, feet flat; dumbbells pressed up over the upper chest → lowered beside the upper chest. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const SEAT_TOP = 46;
const TORSO = -60; // backrest ~30° above horizontal
const PELVIS = { x: 0, y: SEAT_TOP + 9 };
// Torso direction and shoulder position.
const rad = (d: number) => (d * Math.PI) / 180;
const SH = { x: PELVIS.x + 52 * Math.sin(rad(TORSO)), y: PELVIS.y + 52 * Math.cos(rad(TORSO)) };

function build(grip: { x: number; y: number }): Pose {
  const p: Pose = { ...SEATED, anchor: { joint: 'pelvis', ...PELVIS }, torso: TORSO, head: -40 };
  const leg = reachLeg(p, 'near', { x: 62, y: 6 });
  const withLegs: Pose = { ...p, nearLeg: leg, farLeg: leg };
  const arm = reachArm(withLegs, 'near', grip);
  return { ...withLegs, nearArm: arm, farArm: arm };
}

export const inclineDumbbellPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build({ x: SH.x + 12, y: SH.y + 60 }),
  finish: build({ x: SH.x + 12, y: SH.y + 16 }),
  labels: { start: 'Press', finish: 'Lower' },
  depth: 8,
  motion: 'hands',
  props: [
    { type: 'incline_bench', attach: 'fixed', at: { x: -6, y: SEAT_TOP }, angle: 60, length: 80 },
    { type: 'dumbbell', attach: 'hands', angle: 90, size: 10 },
  ],
  motionChecked: false,
};
export default inclineDumbbellPress;
