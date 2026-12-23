/** Seated dumbbell wrist curl: sitting on the end of a flat bench, leaning forward, forearms resting along the thighs with the wrists just past the knees, palms up; hands lowered toward the floor → curled up. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const BENCH_TOP = 42;

/** Forearms on the thighs; only the hand angle moves (0 = pointing at the floor, 90 = straight ahead). */
export function forearmsOnThighs(hand: number): Pose {
  const p: Pose = { ...SEATED, torso: 32, head: 30 };
  const knee = solvePose(p).near.knee;
  // Grip point a hand's length past the knee, a little above the thigh, so the forearm rests along it.
  const arm = reachArm(p, 'near', { x: knee.x + 8, y: knee.y + 5 }, 'natural', true);
  const limb = { ...arm, end: hand };
  return { ...p, nearArm: limb, farArm: { ...limb } };
}

export function wristCurlSet(props: PoseSet['props'], down: number, up: number, labels: PoseSet['labels']): PoseSet {
  return {
    schemaVersion: 1,
    view: 'side',
    facing: 'right',
    ground: 'fixed',
    start: forearmsOnThighs(down),
    finish: forearmsOnThighs(up),
    props: [{ type: 'flat_bench', attach: 'fixed', at: { x: -12, y: BENCH_TOP }, length: 56 }, ...props],
    motionChecked: false,
    labels,
    depth: 2,
    motion: 'hands',
  };
}

export const dumbbellWristCurl = wristCurlSet([{ type: 'dumbbell', attach: 'near_hand', angle: 90, size: 9 }], 35, 135, { start: 'Wrists down', finish: 'Curl up' });
export default dumbbellWristCurl;
