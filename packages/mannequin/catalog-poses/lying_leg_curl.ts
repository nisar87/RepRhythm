/** Lying leg curl: face down on the bench, knees just past the pad edge, hands on the handles; legs straight → heels curled toward the glutes, roller on the back of the lower legs. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { LYING_PRONE } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const BENCH_TOP = 46;
const PELVIS = { x: 0, y: BENCH_TOP + 11 };
const HANDLE = { x: 72, y: BENCH_TOP - 8 };

const base: Pose = { ...LYING_PRONE, anchor: { joint: 'pelvis', ...PELVIS }, torso: 92, head: 80 };
const arm = reachArm(base, 'near', HANDLE);

function build(nearLeg: Pose['nearLeg']): Pose {
  return { ...base, nearArm: arm, farArm: arm, nearLeg, farLeg: { ...nearLeg } };
}

// Shins: straight back along the bench → raised past vertical toward the glutes.
const start = build({ upper: -88, lower: -88, end: -45 });
const finish = build({ upper: -86, lower: -196, end: -161 });
const knee = solvePose(start).near.knee;

export const lyingLegCurl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'flat_bench', attach: 'fixed', at: { x: 18, y: BENCH_TOP }, length: 112 },
    // Attached to the feet so the roller sits behind the ankles (the renderer puts a 'feet'
    // pad on the heel side); foot angles + this small offset land it on the back of the lower
    // shins just above the heels in both frames.
    { type: 'machine_pad', attach: 'feet', at: { x: 2.5, y: 0.5 }, size: 6.5, anchor: knee },
    { type: 'machine_handle', attach: 'fixed', at: HANDLE },
  ],
  motionChecked: false,
  labels: { start: 'Legs long', finish: 'Curl' },
  depth: 4,
  motion: 'feet',
};
export default lyingLegCurl;
