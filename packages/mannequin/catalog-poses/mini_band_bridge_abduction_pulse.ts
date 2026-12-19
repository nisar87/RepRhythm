/**
 * Mini band bridge hold with knee pulses (side view): hips held high in a bridge, band above the knees,
 * knees hip-width → knees pushed out wide against the band, feet unchanged.
 * The near knee moving out to the side comes toward the viewer, so in side view it swings toward the
 * hip–ankle line and its thigh and shin look shorter (foreshortened); the band stretches between the knees.
 */
import type { Limb2, Pose, PoseSet } from '@reprhythm/contracts';
import { HOOK_LYING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const SHOULDER = { x: 0, y: 11 };
const ANKLE = { x: 95, y: 6 };
const TORSO = -114;
/** How far each knee rotates out to the side (degrees about the hip–ankle line). */
const KNEES_OUT = 60;

const bridge: Pose = (() => {
  const p: Pose = { ...HOOK_LYING, anchor: { joint: 'shoulder', ...SHOULDER }, torso: TORSO, head: -86 };
  const leg = reachLeg(p, 'near', ANKLE);
  const arm = { upper: 85, lower: 87, end: 90 };
  return { ...p, nearLeg: leg, farLeg: leg, nearArm: arm, farArm: arm };
})();

const deg = (r: number) => (r * 180) / Math.PI;
const r1 = (n: number) => Math.round(n * 1000) / 1000;
const angle = (d: { x: number; y: number }) => deg(Math.atan2(d.x, -d.y));

/** Knee rotated out about the hip–ankle line, projected onto the side-view plane. */
function kneesOut(p: Pose, phi: number): Limb2 {
  const sk = solvePose(p);
  const H = sk.near.hip;
  const K = sk.near.knee;
  const A = sk.near.ankle;
  const ax = { x: A.x - H.x, y: A.y - H.y };
  const al = Math.hypot(ax.x, ax.y);
  const u = { x: ax.x / al, y: ax.y / al };
  const t = (K.x - H.x) * u.x + (K.y - H.y) * u.y;
  const foot = { x: H.x + u.x * t, y: H.y + u.y * t };
  const c = Math.cos((phi * Math.PI) / 180);
  const K2 = { x: foot.x + (K.x - foot.x) * c, y: foot.y + (K.y - foot.y) * c };
  const thigh = { x: K2.x - H.x, y: K2.y - H.y };
  const shin = { x: A.x - K2.x, y: A.y - K2.y };
  return {
    upper: Math.round(angle(thigh) * 10) / 10,
    lower: Math.round(angle(shin) * 10) / 10,
    end: p.nearLeg.end ?? 90,
    foreshorten: r1(Math.hypot(thigh.x, thigh.y) / 44),
    foreshortenLower: r1(Math.hypot(shin.x, shin.y) / 44),
  };
}

const out = kneesOut(bridge, KNEES_OUT);
// Only the near knee is drawn swinging out (toward the viewer): the far knee's matching move away from the
// viewer would project onto the same spot, and keeping it in place shows the gap and the stretched band.
const finish: Pose = { ...bridge, nearLeg: out };

export const bridgeAbductionPulse: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: bridge,
  finish,
  props: [
    { type: 'mat', attach: 'fixed', at: { x: 45, y: 0 }, length: 190 },
    { type: 'mini_loop_band', attach: 'knees' },
  ],
  motionChecked: false,
  labels: { start: 'Bridge hold', finish: 'Knees out' },
  depth: 7,
  motion: 'none',
};
export default bridgeAbductionPulse;
