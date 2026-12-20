/**
 * Pose description for the SVG mannequin (packages/mannequin).  schemaVersion 1.
 *
 * ─── AUTHORING GUIDE (read this; it is all you need) ────────────────────────
 *
 * Every exercise has a START and a FINISH pose of one figure, plus props.
 * Start from a preset (STANDING, SEATED, LYING_SUPINE, HOOK_LYING,
 * LYING_PRONE, HANDS_AND_KNEES, HANGING) and override only what changes:
 *
 *     const start: Pose = { ...STANDING, nearArm: { upper: 0, lower: 90 } };
 *
 * WORLD: units are "figure units" (standing height = 180, ~1 unit ≈ 1 cm).
 *   The floor is y = 0 and y grows UPWARD. x grows toward the direction the
 *   figure FACES (we mirror for facing: 'left'), so author everything as if
 *   the figure faces right: +x = in front of the figure, −x = behind it.
 *
 * ANGLES are ABSOLUTE (relative to the world, not to the parent segment), in
 *   degrees, and the sign rule is the same for every segment:
 *
 *       POSITIVE = the segment swings toward the direction the figure faces.
 *
 *   • Limbs (upper arm, forearm, hand, thigh, shin, foot) measure from
 *     STRAIGHT DOWN:   0 = hanging down,  90 = pointing forward (horizontal),
 *     180 = straight up,  −90 = pointing backward,  −45 = down-and-back.
 *   • Torso and head measure from STRAIGHT UP:  0 = upright, 45 = leaning
 *     forward 45°, 90 = horizontal face-down-ish (chest toward floor, as in a
 *     plank), −90 = horizontal lying on the back (head BEHIND the hips),
 *     −30 = leaning back.
 *   The torso angle is the line hip → shoulder. The head angle is the line
 *   shoulder → head centre (omit `head` to keep the neck in line with the
 *   torso).
 *
 *   Cheat-sheet (figure faces right):
 *     standing                        torso 0, all limbs 0, feet end 90
 *     arms straight forward           upper 90, lower 90
 *     arms overhead                   upper 180, lower 180
 *     biceps curl top                 upper 0 (or ~10), lower 140
 *     sitting on a chair              thigh 90, shin 0, torso 0
 *     squat bottom (thighs parallel)  thigh 85, shin −35 (knee ahead of ankle), torso 45
 *     lying on back, legs straight    torso −90, thigh 90, shin 90, foot end 180
 *     lying on front (prone)          torso 90, thigh −90, shin −90
 *     knee bend rule: shin angle ≤ thigh angle (knee flexion = thigh − shin)
 *     elbow bend rule: forearm angle ≥ upper-arm angle (elbow flexion = lower − upper)
 *
 *   Arms out to the side (hands on a back-squat bar, wide-grip pulldown)
 *   look as if the elbow bends backward in side view: set `projected: true`
 *   on that arm, e.g. back squat: upper = −12 − torso, lower = upper + 187.
 *
 *   `end` = hand or foot direction. Defaults: hand = forearm angle (straight
 *   wrist); foot = shin + 90 (neutral ankle, foot square to the shin). The
 *   foot vector runs heel → toe; standing flat it is 90. On tiptoe ≈ 40–50.
 *   Hands flat on the floor (push-up, quadruped): hand end = 90.
 *
 * PLACEMENT: `anchor` pins ONE named joint at a world point; the rest of the
 *   body hangs off it by forward kinematics. Pick whatever stays still in the
 *   movement so frames line up:
 *     squat / deadlift / standing work → { joint: 'nearHeel', x: 0, y: 0 }
 *     seated machine                   → { joint: 'pelvis', x: …, y: seat top + 8 }
 *     pull-up / hanging                → { joint: 'nearGrip', x: 0, y: barY }
 *     glute bridge / floor work        → { joint: 'shoulder', x: 0, y: 11 } (shoulders stay
 *                                        down; place the feet with reachLeg)
 *   Joints: pelvis, shoulder, head, nearElbow, nearWrist, nearGrip, nearKnee,
 *   nearAnkle, nearHeel, nearToe (and far* equivalents). The grip is the
 *   centre of the closed hand, where a bar/handle sits.
 *   Set PoseSet.ground = 'auto' to additionally drop/raise each frame so its
 *   lowest point touches the floor (handy for floor work; x is kept).
 *
 * SEGMENT LENGTHS ARE FIXED (you cannot stretch a limb). See SEGMENT below:
 *   hip height standing 94, shoulder 146, thigh 44, shin 44, upper arm 30,
 *   forearm 27, hand to grip 7, torso (hip→shoulder) 52, head radius 12.
 *   Body half-thickness for floor contact: torso 11, head 12, thigh 7.5,
 *   shin 6, upper arm 5.5, forearm 4.5. So lying on the back puts the
 *   pelvis/shoulder line at y ≈ 11.
 *
 * NEAR vs FAR: in side view "near" limbs are on the viewer's side (drawn dark
 *   and in front); "far" limbs are behind the body (drawn light). For
 *   symmetric moves give both the same angles (the far one is hidden behind
 *   the near one, which is correct). Offset the far limb a few degrees if you
 *   want it to peek out; for split stances / single-arm work they differ.
 *
 * FRONT VIEW (`view: 'front'`): the figure faces the viewer. Limb angles are
 *   abduction: 0 = down, positive = out to that limb's own side, 180 = arm
 *   overhead. Torso/head positive = tilt toward the viewer's right. "near" =
 *   the limbs on the viewer's left, "far" = viewer's right. Only frontal-plane
 *   moves read in front view (jacks, lateral raise, overhead press, side
 *   bends, band walks). Flexion toward the viewer cannot be shown; prefer
 *   side view whenever the movement is mostly forward/back. Range checks for
 *   hip/shoulder are measured from the torso line, so a tilted body (side
 *   plank: torso ±70) needs limb angles tilted with it. A limb pointing at the
 *   viewer (either view) can be shortened with `foreshorten`.
 *
 * PROPS follow joints when `attach` names a body point; otherwise `attach:
 *   'fixed'` and `at` is a world point. Positions/sizes (figure units):
 *     barbell/ez_bar  attach hands | upper_back | front_shoulders | hips | fixed.
 *                     Drawn end-on as an orange plate (radius = `size`, default 17;
 *                     front view: whole bar with plates).
 *     dumbbell        attach near_hand | far_hand | hands (one per hand)
 *     kettlebell      attach hands | near_hand | far_hand (hangs below grip)
 *     plate           attach hands | near_hand | chest | upper_back | fixed
 *     flat_bench      fixed; `at` = centre of the pad top; length (110), height = pad-top y
 *     incline_bench   fixed; `at` = seat-front top; `angle` backrest from vertical (default 45);
 *                     backrest reaches behind (−x)
 *     box / chair     fixed; `at` = centre of the top surface; length = width (40)
 *     rack            fixed; `at.x` = upright x, `height` = J-hook height
 *     machine_seat    fixed; `at` = front edge of seat top; `angle` backrest lean back
 *                     from vertical (default 10, omit backrest with angle −1)
 *     machine_pad     attach ankles | shins | knees | thighs | upper_back | chest | fixed (roller pad
 *                     on the front of that segment); optional `anchor` = lever pivot, e.g.
 *                     the knee point for a leg extension (draws the lever arm)
 *     machine_handle  attach hands (grip handle or bar end); optional `anchor` = pivot
 *     cable           attach hands | ankles | …; `anchor` = pulley point (draws pulley + line)
 *   One-leg attach points: near_knee | far_knee | near_ankle | far_ankle | near_foot | far_foot
 *     (ankle cuff on the working leg, a footplate under one foot).
 *     weight_stack    fixed; `at` = floor centre of the stack, height (default 120)
 *     mini_loop_band  attach knees (just above the knees) | thighs | ankles | feet
 *     long_loop_band  attach hands/feet/…; `anchor` = other end (e.g. under feet or a post)
 *     pullup_bar      fixed; `at` = bar position (or attach hands)
 *     mat             fixed; `at.x` = mat centre, length (default 180)
 *     wall            fixed; `at.x` = wall face
 *   `at` on an attached prop is an OFFSET from the joint point.
 *
 * HELPERS in @reprhythm/mannequin: `reachArm(pose, 'near', {x, y})` returns
 *   arm angles that put the grip on a point (bar, handle, floor);
 *   `reachLeg(pose, 'near', {x, y})` puts the ankle on a point. The anchor
 *   must not be on the limb you solve. Paste the numbers or call them in TS.
 *
 * VALIDATE with `validatePoseSet` from @reprhythm/mannequin: it checks this
 * schema plus joint ranges (no knee/elbow hyperextension beyond 10°, etc.),
 * body parts below the floor, and prop requirements, with readable messages.
 * Render with `renderPair(poseSet)` and LOOK at the result.
 */
import { z } from 'zod';

const Angle = z.number().min(-360).max(360);
const Point = z.object({ x: z.number(), y: z.number() });
export type Point = z.infer<typeof Point>;

/** Fixed segment lengths and body thicknesses (figure units). */
export const SEGMENT = {
  thigh: 44,
  shin: 44,
  ankleHeight: 6,
  heelBack: 5,
  toeFront: 19,
  torso: 52,
  neck: 10,
  headRadius: 12,
  upperArm: 30,
  forearm: 27,
  grip: 7,
} as const;

export const HALF_THICKNESS = {
  torso: 11,
  head: 12,
  thigh: 7.5,
  shin: 6,
  upperArm: 5.5,
  forearm: 4.5,
  hand: 4.5,
  foot: 0,
} as const;

export const Limb2 = z.object({
  /** Upper segment (upper arm / thigh) absolute angle, 0 = down, + = forward. */
  upper: Angle,
  /** Lower segment (forearm / shin) absolute angle, 0 = down, + = forward. */
  lower: Angle,
  /** Hand / foot absolute angle. Default: hand = lower, foot = lower + 90. */
  end: Angle.optional(),
  /**
   * Arms only: the arm is out to the side (abducted/rotated), so the side-view
   * angles are a projection and the elbow may appear to bend backward (hands
   * on a back-squat bar, wide-grip pulldown). Skips elbow/shoulder range checks.
   */
  projected: z.boolean().optional(),
  /**
   * The upper segment points toward (or away from) the viewer, so it is drawn
   * shorter (1 = full length). E.g. thighs ~0.25 for a seated figure seen from
   * the front (hip abduction machine); arms ~0.3 for a prone T raise seen from the side.
   */
  foreshorten: z.number().min(0.1).max(1).optional(),
  /** Same for the lower segment (forearm + hand, or shin): a whole arm out to the side, seen from the side. */
  foreshortenLower: z.number().min(0.1).max(1).optional(),
});
export type Limb2 = z.infer<typeof Limb2>;

export const JointName = z.enum([
  'pelvis',
  'shoulder',
  'head',
  'nearElbow',
  'nearWrist',
  'nearGrip',
  'nearKnee',
  'nearAnkle',
  'nearHeel',
  'nearToe',
  'farElbow',
  'farWrist',
  'farGrip',
  'farKnee',
  'farAnkle',
  'farHeel',
  'farToe',
]);
export type JointName = z.infer<typeof JointName>;

export const PropType = z.enum([
  'barbell',
  'ez_bar',
  'dumbbell',
  'kettlebell',
  'plate',
  'flat_bench',
  'incline_bench',
  'box',
  'chair',
  'rack',
  'mini_loop_band',
  'ankle_cuff',
  'long_loop_band',
  'cable',
  'machine_seat',
  'machine_pad',
  'machine_handle',
  'weight_stack',
  'pullup_bar',
  'mat',
  'wall',
]);
export type PropType = z.infer<typeof PropType>;

export const PropAttach = z.enum([
  'hands',
  'near_hand',
  'far_hand',
  'upper_back',
  'front_shoulders',
  'chest',
  'hips',
  'thighs',
  'knees',
  'shins',
  'ankles',
  'feet',
  'near_knee',
  'far_knee',
  'near_ankle',
  'far_ankle',
  'near_foot',
  'far_foot',
  'fixed',
]);
export type PropAttach = z.infer<typeof PropAttach>;

export const Prop = z.object({
  type: PropType,
  /** Body point the prop follows between frames, or 'fixed' (uses `at`). */
  attach: PropAttach.default('fixed'),
  /** World point when attach = 'fixed'; otherwise an offset from the body point. */
  at: Point.optional(),
  /** Angle hint in degrees (bench incline, backrest lean, dumbbell tilt). */
  angle: Angle.optional(),
  /** Length / width hint (bench length, mat length, box width). */
  length: z.number().positive().optional(),
  /** Height hint (bench/box/seat top, rack hook height, stack height). */
  height: z.number().nonnegative().optional(),
  /** Size hint (plate radius, kettlebell size). */
  size: z.number().positive().optional(),
  /** Other end for cables, long bands and levers (world point, figure units). */
  anchor: Point.optional(),
});
export type Prop = z.infer<typeof Prop>;
export type PropInput = z.input<typeof Prop>;

export const Anchor = z.object({ joint: JointName, x: z.number(), y: z.number() });
export type Anchor = z.infer<typeof Anchor>;

export const Pose = z.object({
  /** Which joint is pinned where (see guide). */
  anchor: Anchor,
  /** Hip → shoulder line. 0 = upright, + = leaning toward facing direction. */
  torso: Angle,
  /** Shoulder → head line, same convention as torso. Default: = torso. */
  head: Angle.optional(),
  /** Scapular elevation in author units. Head and torso remain fixed. */
  shoulderLift: z.number().min(0).max(9).optional(),
  nearArm: Limb2,
  farArm: Limb2,
  nearLeg: Limb2,
  farLeg: Limb2,
});
export type Pose = z.infer<typeof Pose>;

export const PoseSet = z.object({
  schemaVersion: z.literal(1),
  view: z.enum(['side', 'front']).default('side'),
  /** Direction the figure faces in the picture (author as if 'right'). */
  facing: z.enum(['left', 'right']).default('right'),
  /** 'auto' = after anchoring, shift each frame vertically so its lowest point touches the floor. */
  ground: z.enum(['auto', 'fixed']).default('fixed'),
  start: Pose,
  finish: Pose,
  /** Props shared by both frames (positions follow the attached joints). */
  props: z.array(Prop).max(8).default([]),
  /** True once a reviewer has checked the movement path between start and finish. */
  motionChecked: z.boolean().default(false),
  /** Short action captions for the two stills, e.g. Lower / Press. */
  labels: z.object({ start: z.string().min(1).max(14), finish: z.string().min(1).max(14) }).optional(),
  /**
   * Slight three-quarter hint: shift the far-side limbs (and anything they hold)
   * this many units sideways so both arms/legs stay visible. 0 = pure side view.
   */
  depth: z.number().min(-14).max(14).default(0),
  /** Which body part gets the small movement arrow. 'auto' picks the one that travels furthest. */
  motion: z.enum(['auto', 'hands', 'hips', 'knees', 'feet', 'none']).default('auto'),
});
export type PoseSet = z.infer<typeof PoseSet>;
export type PoseSetInput = z.input<typeof PoseSet>;

// ─── Presets ────────────────────────────────────────────────────────────────
// Start from one of these and override what differs. All face right.

const DOWN: Limb2 = { upper: 0, lower: 0 };

/** Standing tall, arms by the sides, heel of the near foot at the origin. */
export const STANDING: Pose = {
  anchor: { joint: 'nearHeel', x: 0, y: 0 },
  torso: 0,
  nearArm: DOWN,
  farArm: DOWN,
  nearLeg: { upper: 0, lower: 0, end: 90 },
  farLeg: { upper: 0, lower: 0, end: 90 },
};

/** Sitting upright on a 42-high seat (pelvis at x = 0), feet flat on the floor, hands on thighs. */
export const SEATED: Pose = {
  anchor: { joint: 'pelvis', x: 0, y: 50 },
  torso: 0,
  nearArm: { upper: 10, lower: 70 },
  farArm: { upper: 10, lower: 70 },
  nearLeg: { upper: 90, lower: 0, end: 90 },
  farLeg: { upper: 90, lower: 0, end: 90 },
};

/** Lying on the back, legs straight, arms by the sides; head toward −x. */
export const LYING_SUPINE: Pose = {
  anchor: { joint: 'pelvis', x: 0, y: 11 },
  torso: -90,
  head: -86,
  nearArm: { upper: 82, lower: 88, end: 90 },
  farArm: { upper: 82, lower: 88, end: 90 },
  nearLeg: { upper: 90, lower: 90, end: 170 },
  farLeg: { upper: 90, lower: 90, end: 170 },
};

/** Lying on the back with knees bent and feet flat (bridge / crunch start). */
export const HOOK_LYING: Pose = {
  anchor: { joint: 'pelvis', x: 0, y: 11 },
  torso: -90,
  head: -86,
  nearArm: { upper: 82, lower: 88, end: 90 },
  farArm: { upper: 82, lower: 88, end: 90 },
  nearLeg: { upper: 135, lower: 35, end: 90 },
  farLeg: { upper: 135, lower: 35, end: 90 },
};

/** Lying face down, arms by the sides; head toward +x. */
export const LYING_PRONE: Pose = {
  anchor: { joint: 'pelvis', x: 0, y: 11 },
  torso: 90,
  head: 87,
  nearArm: { upper: -90, lower: -90 },
  farArm: { upper: -90, lower: -90 },
  nearLeg: { upper: -90, lower: -90, end: -40 },
  farLeg: { upper: -90, lower: -90, end: -40 },
};

/** Quadruped: hands under shoulders, knees under hips, back flat. */
export const HANDS_AND_KNEES: Pose = {
  anchor: { joint: 'nearKnee', x: 0, y: 7.5 },
  torso: 77,
  head: 85,
  nearArm: { upper: 0, lower: 0, end: 90 },
  farArm: { upper: 0, lower: 0, end: 90 },
  nearLeg: { upper: 0, lower: -90, end: -60 },
  farLeg: { upper: 0, lower: -90, end: -60 },
};

/** Dead hang from a bar at y = 225 (hands overhead, body straight). */
export const HANGING: Pose = {
  anchor: { joint: 'nearGrip', x: 0, y: 225 },
  torso: 0,
  nearArm: { upper: 172, lower: 176 },
  farArm: { upper: 172, lower: 176 },
  nearLeg: { upper: 0, lower: 0, end: 60 },
  farLeg: { upper: 0, lower: 0, end: 60 },
};

/** Named presets for tooling/discovery. */
export const POSE_PRESETS = {
  STANDING,
  SEATED,
  LYING_SUPINE,
  HOOK_LYING,
  LYING_PRONE,
  HANDS_AND_KNEES,
  HANGING,
} as const;
