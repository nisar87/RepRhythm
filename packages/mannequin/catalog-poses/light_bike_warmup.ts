/**
 * Light bike warm-up: seated upright and relaxed on a stationary bike, hands resting on the bars, one pedal at the top → pedals half a turn on.
 * No bike prop exists: a backless machine_seat is the saddle, a machine_handle on a stem is the handlebar
 * (its pivot circle sits on the crank), and a fixed machine_pad disc is the flywheel.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const SADDLE_TOP = 92;
const PELVIS = { x: 0, y: SADDLE_TOP + 8 };
const CRANK = { x: 32, y: 40 };
const CRANK_R = 16;
const BARS = { x: 54, y: 112 };
const FLYWHEEL = { x: 80, y: 40 };

const base: Pose = { ...SEATED, anchor: { joint: 'pelvis', ...PELVIS }, torso: 10, head: 6 };
const arm = reachArm(base, 'near', BARS);

/** Ankle on the pedal circle at crank angle `deg` (0 = top, 180 = bottom, clockwise as seen facing right). */
function pedal(deg: number) {
  const r = (deg * Math.PI) / 180;
  return { x: CRANK.x + Math.sin(r) * CRANK_R, y: CRANK.y + Math.cos(r) * CRANK_R };
}

function build(nearDeg: number): Pose {
  const nearLeg = reachLeg(base, 'near', pedal(nearDeg), nearDeg > 90 ? 100 : 95);
  const farLeg = reachLeg(base, 'far', pedal(nearDeg + 180), nearDeg + 180 > 270 ? 95 : 100);
  return { ...base, nearArm: arm, farArm: arm, nearLeg, farLeg };
}

export const lightBikeWarmup: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(0),
  finish: build(180),
  props: [
    { type: 'machine_pad', attach: 'fixed', at: FLYWHEEL, size: 16 },
    { type: 'machine_seat', attach: 'fixed', at: { x: 10, y: SADDLE_TOP }, length: 24, angle: -1 },
    { type: 'machine_handle', attach: 'fixed', at: BARS, anchor: FLYWHEEL },
    { type: 'machine_handle', attach: 'fixed', at: { x: -2, y: 22 }, anchor: CRANK },
  ],
  motionChecked: false,
  labels: { start: 'Easy pedal', finish: 'Half turn' },
  depth: 6,
  motion: 'feet',
};
export default lightBikeWarmup;
