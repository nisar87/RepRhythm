import type { PoseSet } from '@reprhythm/contracts';
import base from './machine_lateral_raise.js';

export default {
  ...base,
  finish: { ...base.finish, farArm: base.start.farArm },
  labels: { start: 'Arms down', finish: 'Raise one arm' },
} satisfies PoseSet;
