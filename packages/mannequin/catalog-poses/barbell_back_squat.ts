/** Barbell back squat: bar across the upper back, standing → thighs ~parallel. (A rack prop is optional; omitted to keep the figure large on phones.) */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const barbell = { type: 'barbell', attach: 'upper_back' } as const;

/**
 * Hands on a back-squat bar. The arm is out to the side, so in side view the
 * elbow tucks down under the shoulder and the forearm points up to the bar
 * (a projected arm: the elbow appears to bend "backward"). Angles are kept
 * relative to the torso so the arm rides along as the torso leans.
 */
function withHandsOnBar(p: Pose): Pose {
  const upper = -12 - p.torso;
  const arm = { upper, lower: upper + 187, projected: true };
  return { ...p, nearArm: arm, farArm: { ...arm } };
}

const start = withHandsOnBar({ ...STANDING, torso: 3 });

const finish = withHandsOnBar({
  ...STANDING,
  torso: 45,
  head: 25,
  nearLeg: { upper: 82, lower: -35, end: 90 },
  farLeg: { upper: 82, lower: -35, end: 90 },
});

export const backSquat: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { ...barbell },
  ],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Squat' },
  depth: 0,
  motion: 'auto',
};
export default backSquat;
