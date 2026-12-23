/** Shared incline barbell press: reclined ~30°, bar over the upper chest → lowered to touch it (not the neck). */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../../src/ik.js';

const SEAT_TOP = 46;
const TORSO = -60;
const PELVIS = { x: 0, y: SEAT_TOP + 9 };
const rad = (d: number) => (d * Math.PI) / 180;
const SH = { x: PELVIS.x + 52 * Math.sin(rad(TORSO)), y: PELVIS.y + 52 * Math.cos(rad(TORSO)) };

function build(grip: { x: number; y: number }): Pose {
  const p: Pose = { ...SEATED, anchor: { joint: 'pelvis', ...PELVIS }, torso: TORSO, head: -40 };
  const leg = reachLeg(p, 'near', { x: 62, y: 6 });
  const withLegs: Pose = { ...p, nearLeg: leg, farLeg: leg };
  const arm = reachArm(withLegs, 'near', grip);
  return { ...withLegs, nearArm: arm, farArm: arm };
}

export function inclineBarPress(rack: { x: number; height: number }): PoseSet {
  return {
    schemaVersion: 1,
    view: 'side',
    facing: 'right',
    ground: 'fixed',
    start: build({ x: SH.x + 22, y: SH.y + 56 }),
    finish: build({ x: SH.x + 22, y: SH.y + 14 }),
    labels: { start: 'Arms straight', finish: 'Lower' },
    depth: 8,
    motion: 'hands',
    props: [
      { type: 'incline_bench', attach: 'fixed', at: { x: -6, y: SEAT_TOP }, angle: 60, length: 80 },
      { type: 'rack', attach: 'fixed', at: { x: rack.x, y: 0 }, height: rack.height },
      { type: 'barbell', attach: 'hands' },
    ],
    motionChecked: false,
  };
}
