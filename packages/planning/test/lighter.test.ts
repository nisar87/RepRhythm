import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET } from '@reprhythm/contracts';
import { buildWorkout, catalogView, composeFromTemplate, type PlanningContext } from '../src/index.js';
import { approvedIds, asApproved } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const B = approvedIds();
const catalog = catalogView([...load('gym'), ...load('home-bands')].filter((e) => B.has(e.id)).map(asApproved));
const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };
const body = composeFromTemplate({ daysPerWeek: 3, experience: 'intermediate', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: gym, homeCtx: null, catalog, sessionMinutes: 60 });

describe('lighter week and lighter days never add load (audit B6)', () => {
  // Last time every set hit the top of the range: a normal day says "try more".
  const topOfRange = (exerciseId: string) => {
    const item = body.slots[0]!.items.find((i) => i.gymExerciseId === exerciseId);
    const reps = item?.repsMax ?? 12;
    return [{ workoutId: 'w0', localDate: '2026-12-20', effortFeedback: 'about_right' as const, sets: [0, 1, 2].map((i) => ({ id: `s${i}`, itemKey: item?.key ?? 'x', exerciseId, setIndex: i, reps, loadKg: 40, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: '2026-12-20T10:00:00Z' })) }];
  };
  const build = (week: number, readiness: 'normal' | 'lighter') => buildWorkout({ program: body, slotIndex: 0, week, ctx: gym, catalog, historyFor: topOfRange, bandLevels: { mini: [], long: [] }, minutesCap: null, readiness, today: '2026-12-23' });
  const loaded = (w: ReturnType<typeof build>) => w.items.filter((i) => i.loadType !== 'bodyweight' && i.suggestedLoadKg !== null);

  it('a normal day suggests more than 40 kg somewhere', () => {
    expect(loaded(build(1, 'normal')).some((i) => i.suggestedLoadKg! > 40)).toBe(true);
  });
  it('"go lighter" keeps 40 kg at most, with no "try" note', () => {
    for (const i of loaded(build(1, 'lighter'))) {
      expect(i.suggestedLoadKg!).toBeLessThanOrEqual(40);
      expect(i.notes.join(' ')).not.toMatch(/\btry\b/i);
    }
  });
  it('the lighter week suggests about 10% less', () => {
    for (const i of loaded(build(body.lighterWeek!, 'normal'))) expect(i.suggestedLoadKg!).toBeLessThanOrEqual(36);
  });
});
