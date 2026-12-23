/** Extra exercises a person adds to a session (D-46). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET } from '@reprhythm/contracts';
import { buildWorkout, catalogView, composeFromTemplate, MAX_EXTRAS_PER_SESSION, type PlanningContext } from '../src/index.js';
import { asApproved } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => asApproved(Exercise.parse(x)));
const catalog = catalogView([...load('gym'), ...load('home-bands')]);
const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };
const body = composeFromTemplate({ daysPerWeek: 4, experience: 'experienced', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], gymCtx: gym, homeCtx: null, catalog, sessionMinutes: 60, focusAreas: [] });
const build = (extras: { key: string; exerciseId: string }[], more: Partial<Parameters<typeof buildWorkout>[0]> = {}) =>
  buildWorkout({ program: body, slotIndex: 0, week: 1, ctx: gym, catalog, historyFor: () => [], bandLevels: { mini: [], long: [] }, minutesCap: null, extras, ...more });
const code = body.slots[0]!.slotCode;

describe('extra exercises', () => {
  it('go last, as a 2-set finisher with wrist reps of 12-20', () => {
    const w = build([{ key: `${code}.x1`, exerciseId: 'dumbbell_wrist_curl' }]);
    const last = w.items[w.items.length - 1]!;
    expect(last).toMatchObject({ exerciseId: 'dumbbell_wrist_curl', role: 'accessory', sets: 2, repsMin: 12, repsMax: 20, restSeconds: 60 });
    expect(last.notes.join(' ')).toContain('dropped first');
  });

  it('are the first thing dropped when time is short', () => {
    const full = build([{ key: `${code}.x1`, exerciseId: 'dumbbell_wrist_curl' }]);
    const cap = full.estimatedMinutes - 3;
    const w = build([{ key: `${code}.x1`, exerciseId: 'dumbbell_wrist_curl' }], { minutesCap: cap });
    expect(w.items.some((i) => i.exerciseId === 'dumbbell_wrist_curl')).toBe(false);
    expect(w.dropped.find((d) => d.key === `${code}.x1`)?.reason).toBe('Dropped to fit your time');
    const planned = build([]).items.map((i) => i.key);
    expect(w.items.map((i) => i.key)).toEqual(planned.filter((k) => w.items.some((i) => i.key === k)));
  });

  it('are skipped, with a reason, when not possible here; never twice; at most two', () => {
    const noDb: PlanningContext = { ...gym, inventory: new Set([...FULL_GYM_PRESET].filter((x) => x !== 'dumbbell')) };
    const w = build([{ key: `${code}.x1`, exerciseId: 'dumbbell_wrist_curl' }], { ctx: noDb });
    expect(w.dropped.find((d) => d.key === `${code}.x1`)?.reason).toMatch(/Not possible/);
    const planned = build([]).items[0]!.exerciseId;
    expect(build([{ key: `${code}.x1`, exerciseId: planned }]).items.filter((i) => i.exerciseId === planned)).toHaveLength(1);
    const three = build(['dumbbell_wrist_curl', 'barbell_wrist_curl', 'dumbbell_reverse_wrist_curl'].map((id, n) => ({ key: `${code}.x${n + 1}`, exerciseId: id })));
    expect(three.items.filter((i) => i.key.includes('.x'))).toHaveLength(MAX_EXTRAS_PER_SESSION);
  });

  it('a hidden or pain-paused exercise is not added', () => {
    const w = build([{ key: `${code}.x1`, exerciseId: 'dumbbell_wrist_curl' }], { ctx: { ...gym, hidden: [{ exerciseId: 'dumbbell_wrist_curl', reason: 'pain' } as never] } });
    expect(w.items.some((i) => i.exerciseId === 'dumbbell_wrist_curl')).toBe(false);
  });
});
