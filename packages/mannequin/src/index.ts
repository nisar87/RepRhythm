/**
 * @reprhythm/mannequin — original SVG mannequin figures drawn from pose data.
 * Pose conventions are documented in packages/contracts/src/pose.ts.
 */
export { renderPose, renderPair, renderFramePose, drawPose } from './render.js';
export type { Frame, RenderOptions, PairOptions } from './render.js';
export { interpolatePose } from './interpolate.js';
export { validatePoseSet, formatIssues, SIDE_RANGES, FRONT_RANGES } from './validate.js';
export type { PoseIssue, PoseValidation } from './validate.js';
export { solvePose, solveFrame, jointPoint, lowestPoint, bodyCapsules, limbDir, torsoDir } from './kinematics.js';
export type { Skeleton, SideJoints, Vec, Capsule } from './kinematics.js';
export { LIGHT, DARK, CURRENT_COLOR, resolveTheme, tileTheme } from './theme.js';
export type { MuscleRegion } from './figure.js';
export type { Theme, ThemeOption } from './theme.js';
export {
  STANDING,
  SEATED,
  LYING_SUPINE,
  HOOK_LYING,
  LYING_PRONE,
  HANDS_AND_KNEES,
  HANGING,
  POSE_PRESETS,
  SEGMENT,
} from '@reprhythm/contracts';
export { reachArm, reachLeg, limbAngleOf } from './ik.js';
