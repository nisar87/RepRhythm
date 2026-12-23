/** Standing EZ-bar reverse curl: overhand grip, bar in front of the thighs → curled to shoulder height, elbows by the sides. Same path as the EZ-bar curl. */
import type { PoseSet } from '@reprhythm/contracts';
import base from './ez_bar_curl.js';

export default { ...base, labels: { start: 'Arms down', finish: 'Reverse curl' } } satisfies PoseSet;
