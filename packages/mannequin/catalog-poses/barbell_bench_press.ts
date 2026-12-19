/** Barbell bench press: lying on a flat bench, feet flat; bar held over the shoulders on straight arms → lowered to the lower chest, forearms vertical. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { LYING_SUPINE } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const BENCH_TOP = 44;
const SHOULDER = { x: 0, y: BENCH_TOP + 11 };

function build(grip: { x: number; y: number }): Pose {
  const p: Pose = { ...LYING_SUPINE, anchor: { joint: 'shoulder', ...SHOULDER }, torso: -90, head: -88 };
  const withLegs: Pose = { ...p, nearLeg: { upper: 60, lower: -5, end: 85 }, farLeg: { upper: 60, lower: -5, end: 85 } };
  const leg = reachLeg(withLegs, 'near', { x: 88, y: 7 });
  const arm = reachArm({ ...withLegs, nearLeg: leg, farLeg: leg }, 'near', grip);
  return { ...withLegs, nearLeg: leg, farLeg: leg, nearArm: arm, farArm: arm };
}

export const barbellBenchPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  // Arms locked out over the shoulders → bar on the lower chest (forearms vertical).
  start: build({ x: 4, y: SHOULDER.y + 62 }),
  finish: build({ x: 16, y: SHOULDER.y + 19 }),
  labels: { start: 'Arms straight', finish: 'Lower' },
  depth: 6,
  motion: 'hands',
  props: [
    { type: 'flat_bench', attach: 'fixed', at: { x: 22, y: BENCH_TOP }, length: 104 },
    { type: 'barbell', attach: 'hands', size: 13 },
  ],
  motionChecked: false,
};
export default barbellBenchPress;
