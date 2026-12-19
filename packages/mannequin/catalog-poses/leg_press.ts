/**
 * 45° leg press: reclined on the back pad, hands on the side handles, feet hip-width on the
 * platform; legs nearly straight → knees bent ~90° with thighs toward the chest.
 * The sled platform is drawn as a roller pad under the soles with its rail running up at 45°
 * (machine_pad lever) and a loaded plate on the sled.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { SEATED } from '@reprhythm/contracts';
import { reachArm, reachLeg } from '../src/ik.js';

const SEAT_TOP = 38;
const PELVIS = { x: 0, y: SEAT_TOP + 8 };
const RAIL_DEG = 36; // sled travel above horizontal (the hips sit low, so the leg line is a little flatter than the 45° frame)
const RAIL = { x: Math.cos((RAIL_DEG * Math.PI) / 180), y: Math.sin((RAIL_DEG * Math.PI) / 180) };
const RAIL_ORIGIN = { x: PELVIS.x, y: PELVIS.y + 10 };
const at = (d: number) => ({ x: RAIL_ORIGIN.x + RAIL.x * d, y: RAIL_ORIGIN.y + RAIL.y * d });
const FOOT = 180 + 90 - (90 - RAIL_DEG); // soles flat on the platform, perpendicular to the rail
const HANDLE = { x: 4, y: SEAT_TOP + 6 };
const PAD_R = 7;

const base: Pose = { ...SEATED, anchor: { joint: 'pelvis', ...PELVIS }, torso: -52, head: -32 };
const arm = reachArm(base, 'near', HANDLE);

function build(ankleDist: number): Pose {
  const leg = reachLeg(base, 'near', at(ankleDist), FOOT);
  return { ...base, nearArm: arm, farArm: arm, nearLeg: leg, farLeg: { ...leg } };
}

// Pad offset: from the sole midpoint, push the pad centre onto the far side of the soles.
// The renderer moves machine_pad by (half + r + 0.5) along perpCCW(footUp) = −footDir.
const footDir = { x: Math.sin((FOOT * Math.PI) / 180), y: -Math.cos((FOOT * Math.PI) / 180) };
const shift = 5 + PAD_R + 0.5;
const padOffset = { x: RAIL.x * (PAD_R + 1) + footDir.x * shift, y: RAIL.y * (PAD_R + 1) + footDir.y * shift };

export const legPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(82),
  finish: build(57),
  props: [
    { type: 'machine_seat', attach: 'fixed', at: { x: 30, y: SEAT_TOP }, length: 42, angle: 52 },
    { type: 'machine_pad', attach: 'feet', at: padOffset, size: PAD_R, anchor: at(150) },
    { type: 'plate', attach: 'feet', at: { x: RAIL.x * 26 - footDir.x * 4, y: RAIL.y * 26 - footDir.y * 4 }, size: 13 },
    { type: 'machine_handle', attach: 'fixed', at: HANDLE },
  ],
  motionChecked: false,
  labels: { start: 'Legs extended', finish: 'Lower' },
  depth: 5,
  motion: 'feet',
};
export default legPress;
