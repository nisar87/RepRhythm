/**
 * Incline dumbbell rear delt fly: lying chest-down on an incline bench, toes on the floor, arms hanging
 * straight down with light dumbbells → arms raised out to the sides to shoulder height, elbows slightly
 * bent, chest still on the pad.
 * Side view: arms out to the sides point toward/away from the viewer, so the finish is drawn as projected
 * arms swept back level with the shoulders (the catalog's convention for arms out to the sides).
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
// Arms out to the sides at shoulder height, slight elbow bend (projected).
const raised = { upper: -96, lower: -86, projected: true };

const start: Pose = { ...base, nearArm: hang, farArm: hang };
const finish: Pose = { ...base, nearArm: raised, farArm: raised };

export const dumbbellRearDeltFly: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'incline_bench', attach: 'fixed', at: BENCH, angle: -INCLINE, length: PAD_LEN },
    { type: 'dumbbell', attach: 'hands', angle: 90, size: 8 },
  ],
  motionChecked: false,
  labels: { start: 'Arms hang', finish: 'Raise out' },
  depth: 0,
  motion: 'hands',
};
export default dumbbellRearDeltFly;
