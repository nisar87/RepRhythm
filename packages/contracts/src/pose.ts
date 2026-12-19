/**
 * Pose description for the SVG mannequin (packages/mannequin).
 *
 * A figure is drawn in a side (sagittal) or front view. Segment angles are
 * ABSOLUTE world angles in degrees, measured from straight down (0°),
 * positive = rotating toward the direction the figure faces (counter-clockwise
 * when the figure faces right). So a standing figure has every segment at 0°,
 * except the torso and head which point UP: for torso/head 0° = straight up,
 * positive = leaning toward the facing direction.
 *
 * Units are "figure units": standing height ≈ 180. The floor is y = 0, y grows
 * upward. `pelvis` places the hip joint; the renderer can also auto-ground the
 * lowest foot/hand/body contact when `ground` is "auto".
 */
import { z } from 'zod';

const Angle = z.number().min(-360).max(360);
const Point = z.object({ x: z.number(), y: z.number() });

export const Limb2 = z.object({
  /** Upper segment (upper arm / thigh) absolute angle. */
  upper: Angle,
  /** Lower segment (forearm / shin) absolute angle. */
  lower: Angle,
  /** Hand / foot absolute angle. Optional; defaults derived from lower. */
  end: Angle.optional(),
});
export type Limb2 = z.infer<typeof Limb2>;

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
  'long_loop_band',
  'cable',
  'machine_seat',
  'machine_pad',
  'machine_handle',
  'pullup_bar',
  'mat',
  'wall',
]);
export type PropType = z.infer<typeof PropType>;

export const Prop = z.object({
  type: PropType,
  /**
   * Where the prop sits. Joint anchors follow the figure: e.g. a barbell at
   * "hands" or "upper_back", a mini band "knees" (spanning both knees),
   * "ankles", "thighs". "fixed" uses `at`.
   */
  attach: z.enum([
    'hands',
    'near_hand',
    'far_hand',
    'upper_back',
    'front_shoulders',
    'hips',
    'knees',
    'thighs',
    'ankles',
    'feet',
    'fixed',
  ]),
  /** Fixed position (figure units) when attach = fixed, or offset otherwise. */
  at: Point.optional(),
  /** Optional size/angle hints (e.g. bench length, incline angle, cable anchor point). */
  angle: Angle.optional(),
  length: z.number().positive().optional(),
  height: z.number().nonnegative().optional(),
  /** For cables/long bands: the anchor end in figure units. */
  anchor: Point.optional(),
});
export type Prop = z.infer<typeof Prop>;

export const Pose = z.object({
  pelvis: Point,
  torso: Angle,
  head: Angle.optional(),
  nearArm: Limb2,
  farArm: Limb2,
  nearLeg: Limb2,
  farLeg: Limb2,
});
export type Pose = z.infer<typeof Pose>;

export const PoseSet = z.object({
  schemaVersion: z.literal(1),
  view: z.enum(['side', 'front']),
  /** Direction the figure faces in the picture. */
  facing: z.enum(['left', 'right']).default('right'),
  ground: z.enum(['auto', 'fixed']).default('fixed'),
  start: Pose,
  finish: Pose,
  /** Props shared by both frames (positions follow the attached joints). */
  props: z.array(Prop).max(8).default([]),
  /** True once a reviewer has checked the movement path between start and finish. */
  motionChecked: z.boolean().default(false),
});
export type PoseSet = z.infer<typeof PoseSet>;
