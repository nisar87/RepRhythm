/**
 * Chest-supported incline dumbbell row: lying chest-down on a ~45° incline bench, toes on the floor,
 * arms hanging straight down with dumbbells → dumbbells rowed up beside the lower ribs, elbows behind
 * the torso, chest still on the pad.
 * The incline bench is drawn with a negative angle so its backrest rises toward the head (+x).
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const INCLINE = 50; // pad angle from vertical (≈40° incline)
const BENCH = { x: 0, y: 58 }; // bottom (seat-front) end of the pad
const PAD_LEN = 68;
const r = (INCLINE * Math.PI) / 180;
const along = { x: Math.sin(r), y: Math.cos(r) };
const off = 11 + 8; // torso half-thickness + pad thickness
const onPad = (s: number) => ({ x: BENCH.x + along.x * s - along.y * off, y: BENCH.y + along.y * s + along.x * off });

const pelvis = onPad(PAD_LEN + 2 - 52);
const lying: Pose = { ...STANDING, anchor: { joint: 'pelvis', ...pelvis }, torso: INCLINE, head: 30 };
const leg = reachLeg(lying, 'near', { x: pelvis.x - 38, y: 17 }, 50);
const base: Pose = { ...lying, nearLeg: leg, farLeg: leg };

const hang = { upper: 0, lower: 0 };
// Elbow drawn back just past the back line, forearm hanging: dumbbell beside the lower ribs.
const row = { upper: -82, lower: 14 };

const start: Pose = { ...base, nearArm: hang, farArm: hang };
const finish: Pose = { ...base, nearArm: row, farArm: row };

export const inclineDumbbellRow: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'incline_bench', attach: 'fixed', at: BENCH, angle: -INCLINE, length: PAD_LEN },
    { type: 'dumbbell', attach: 'hands', angle: 90 },
  ],
  motionChecked: false,
  labels: { start: 'Arms hang', finish: 'Row' },
  depth: 0,
  motion: 'hands',
};
export default inclineDumbbellRow;
