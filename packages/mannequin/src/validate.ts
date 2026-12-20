import { PoseSet } from '@reprhythm/contracts';
import type { Limb2, Pose, PoseSet as PoseSetT, Prop } from '@reprhythm/contracts';
import { lowestPoint, solveFrame } from './kinematics.js';

export interface PoseIssue {
  level: 'error' | 'warning';
  /** Dotted path, e.g. "start.nearLeg" or "props.2". */
  path: string;
  message: string;
}

export interface PoseValidation {
  ok: boolean;
  issues: PoseIssue[];
  /** Parsed pose set (defaults applied) when the schema check passed. */
  value?: PoseSetT;
}

/** Normalise an angle into [center − 180, center + 180). */
function wrap(deg: number, center: number): number {
  let d = deg;
  while (d < center - 180) d += 360;
  while (d >= center + 180) d -= 360;
  return d;
}

interface Range {
  name: string;
  min: number;
  max: number;
  hint: string;
}

/** Joint ranges in degrees for side view (sagittal plane). */
export const SIDE_RANGES = {
  knee: { name: 'knee flexion (thigh − shin)', min: -10, max: 160, hint: 'shin angle must not exceed thigh angle by more than 10°' },
  elbow: { name: 'elbow flexion (forearm − upper arm)', min: -10, max: 160, hint: 'forearm angle must not be more than 10° below the upper-arm angle' },
  hip: { name: 'hip flexion (thigh + torso)', min: -35, max: 150, hint: 'thigh too far behind or too far in front of the torso' },
  shoulder: { name: 'shoulder flexion (upper arm + torso)', min: -70, max: 195, hint: 'arm swung beyond what a shoulder allows' },
  ankle: { name: 'ankle (foot − shin)', min: 15, max: 130, hint: 'neutral is 90; tiptoe ≈ 40–50' },
  wrist: { name: 'wrist (hand − forearm)', min: -90, max: 95, hint: 'neutral is 0; hands flat on the floor ≈ 90' },
  neck: { name: 'neck (head − torso)', min: -50, max: 60, hint: 'head tilted too far from the torso line' },
} satisfies Record<string, Range>;

export const FRONT_RANGES = {
  shoulder: { name: 'shoulder abduction (upper arm)', min: -30, max: 190, hint: 'relative to the torso line: 0 = down by the side, 180 = overhead' },
  elbow: { name: 'elbow (forearm − upper arm)', min: -150, max: 150, hint: 'forearm wildly off the upper arm' },
  hip: { name: 'hip abduction (thigh)', min: -25, max: 80, hint: 'relative to the torso line: 0 = along the body, positive = leg out to the side' },
  knee: { name: 'knee (shin − thigh)', min: -40, max: 40, hint: 'front view cannot show much knee bend' },
  neck: { name: 'neck (head − torso)', min: -40, max: 40, hint: 'head tilted too far' },
} satisfies Record<string, Range>;

function check(issues: PoseIssue[], path: string, value: number, r: Range) {
  const mid = (r.min + r.max) / 2;
  const d = wrap(value, mid);
  if (d < r.min || d > r.max) {
    issues.push({
      level: 'error',
      path,
      message: `${r.name} = ${Math.round(d)}°, allowed ${r.min}…${r.max}° (${r.hint})`,
    });
  }
}

function checkSidePose(issues: PoseIssue[], frame: string, pose: Pose) {
  const limbs: [string, Limb2][] = [
    ['nearArm', pose.nearArm],
    ['farArm', pose.farArm],
  ];
  for (const [k, arm] of limbs) {
    if (arm.projected) continue;
    check(issues, `${frame}.${k}`, arm.lower - arm.upper, SIDE_RANGES.elbow);
    check(issues, `${frame}.${k}`, arm.upper + pose.torso, SIDE_RANGES.shoulder);
    if (arm.end !== undefined) check(issues, `${frame}.${k}.end`, arm.end - arm.lower, SIDE_RANGES.wrist);
  }
  for (const [k, leg] of [
    ['nearLeg', pose.nearLeg],
    ['farLeg', pose.farLeg],
  ] as const) {
    check(issues, `${frame}.${k}`, leg.upper - leg.lower, SIDE_RANGES.knee);
    check(issues, `${frame}.${k}`, leg.upper + pose.torso, SIDE_RANGES.hip);
    if (leg.end !== undefined) check(issues, `${frame}.${k}.end`, leg.end - leg.lower, SIDE_RANGES.ankle);
  }
  if (pose.head !== undefined) check(issues, `${frame}.head`, pose.head - pose.torso, SIDE_RANGES.neck);
}

/** Front view: limb angle measured from the torso line. Near limbs mirror (left), so torso tilt subtracts; far limbs add. */
function frontRel(pose: Pose, k: 'nearArm' | 'farArm' | 'nearLeg' | 'farLeg'): number {
  return k.startsWith('near') ? pose[k].upper - pose.torso : pose[k].upper + pose.torso;
}

function checkFrontPose(issues: PoseIssue[], frame: string, pose: Pose) {
  for (const k of ['nearArm', 'farArm'] as const) {
    check(issues, `${frame}.${k}`, frontRel(pose, k), FRONT_RANGES.shoulder);
    check(issues, `${frame}.${k}`, pose[k].lower - pose[k].upper, FRONT_RANGES.elbow);
  }
  for (const k of ['nearLeg', 'farLeg'] as const) {
    check(issues, `${frame}.${k}`, frontRel(pose, k), FRONT_RANGES.hip);
    check(issues, `${frame}.${k}`, pose[k].lower - pose[k].upper, FRONT_RANGES.knee);
  }
  if (pose.head !== undefined) check(issues, `${frame}.head`, pose.head - pose.torso, FRONT_RANGES.neck);
}

const SUPPORT_PROPS = new Set<Prop['type']>([
  'flat_bench',
  'incline_bench',
  'box',
  'chair',
  'machine_seat',
  'pullup_bar',
  'rack',
  'wall',
  'machine_pad',
  'machine_handle',
  'cable',
]);

const ATTACH_OK: Partial<Record<Prop['type'], Prop['attach'][]>> = {
  dumbbell: ['near_hand', 'far_hand', 'hands', 'chest', 'front_shoulders', 'hips', 'fixed'],
  kettlebell: ['hands', 'near_hand', 'far_hand', 'chest', 'front_shoulders', 'fixed'],
  ankle_cuff: ['near_ankle', 'far_ankle'],
  mini_loop_band: ['knees', 'thighs', 'shins', 'ankles', 'feet', 'hands'],
  flat_bench: ['fixed'],
  incline_bench: ['fixed'],
  box: ['fixed'],
  chair: ['fixed'],
  rack: ['fixed'],
  weight_stack: ['fixed'],
  mat: ['fixed'],
  wall: ['fixed'],
};

function checkProps(issues: PoseIssue[], set: PoseSetT) {
  set.props.forEach((p, i) => {
    const path = `props.${i}`;
    const allowed = ATTACH_OK[p.type];
    if (allowed && !allowed.includes(p.attach)) {
      issues.push({ level: 'error', path, message: `${p.type} cannot attach to "${p.attach}" (use one of: ${allowed.join(', ')})` });
    }
    if (p.attach === 'fixed' && !p.at && p.type !== 'mat') {
      issues.push({ level: 'error', path, message: `${p.type} is fixed but has no "at" position` });
    }
    if (p.type === 'cable' && !p.anchor) {
      issues.push({ level: 'error', path, message: 'cable needs an "anchor" (the pulley point)' });
    }
    if (p.type === 'long_loop_band' && !p.anchor) {
      issues.push({ level: 'error', path, message: 'long_loop_band needs an "anchor" (the other end of the band)' });
    }
    if (p.at && p.attach === 'fixed' && p.at.y < -0.5 && p.type !== 'mat') {
      issues.push({ level: 'error', path, message: `${p.type} is placed below the floor (at.y = ${p.at.y})` });
    }
  });
}

/**
 * Validate a pose set: the zod schema, then anatomical sanity rules.
 * Segment lengths are fixed by construction, so only angles, floor contact
 * and props can be wrong. Returns readable issues; `ok` = no errors.
 */
export function validatePoseSet(input: unknown): PoseValidation {
  const parsed = PoseSet.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((iss) => ({
        level: 'error' as const,
        path: iss.path.join('.') || '(root)',
        message: iss.message,
      })),
    };
  }
  const set = parsed.data;
  const issues: PoseIssue[] = [];
  const hasSupport = set.props.some((p) => SUPPORT_PROPS.has(p.type));

  for (const frame of ['start', 'finish'] as const) {
    const pose = set[frame];
    if (set.view === 'side') checkSidePose(issues, frame, pose);
    else checkFrontPose(issues, frame, pose);

    const sk = solveFrame(set, pose);
    const low = lowestPoint(sk);
    if (low.y < -1.5) {
      issues.push({
        level: 'error',
        path: frame,
        message: `${low.part} goes ${Math.abs(low.y).toFixed(1)} units below the floor (y = 0); raise the anchor or change angles`,
      });
    } else if (low.y > 3 && !hasSupport) {
      issues.push({
        level: 'warning',
        path: frame,
        message: `figure floats ${low.y.toFixed(1)} units above the floor with no supporting prop (use ground: 'auto' or adjust the anchor)`,
      });
    }
  }
  if (JSON.stringify(set.start) === JSON.stringify(set.finish)) {
    issues.push({ level: 'warning', path: 'finish', message: 'start and finish are identical (fine only for static holds)' });
  }
  checkProps(issues, set);
  return { ok: !issues.some((i) => i.level === 'error'), issues, value: set };
}

/** Human-readable one-line-per-issue summary. */
export function formatIssues(issues: PoseIssue[]): string {
  return issues.map((i) => `${i.level.toUpperCase()} ${i.path}: ${i.message}`).join('\n');
}
