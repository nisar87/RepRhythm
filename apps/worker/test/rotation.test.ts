/** D-39: in its second block a real account gets rotated accessories everywhere it looks. */
import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';

const back = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) - days * 86400000).toISOString().slice(0, 10);

describe('exercise rotation between blocks', () => {
  it('block 1 is the plan; block 2 rotates accessories and says so on Today, in the workout and in Why', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const call = (m: string, p: string, body?: unknown) => h.call(m, p, { token: acc.token, body });
    const b1 = (await call('GET', '/v1/me/today')).json;
    expect(b1.program.block).toBe(1);
    expect(b1.workout.items.every((i: { rotatedFrom: string | null }) => i.rotatedFrom === null)).toBe(true);
    expect((await call('GET', '/v1/me/plan/why')).json.rotation).toEqual([]);

    // Move the plan's start back one block: today is week 1 of block 2.
    const row = h.db.sqlite.prepare('SELECT id, body FROM programs').get() as { id: string; body: string };
    const weeks = (JSON.parse(row.body) as { blockWeeks: number }).blockWeeks;
    h.db.sqlite.prepare('UPDATE programs SET start_date = ?').run(back(b1.localDate, weeks * 7));

    const b2 = (await call('GET', '/v1/me/today')).json;
    expect(b2.program.block).toBe(2);
    expect(b2.program.week).toBe(1);
    expect(b2.program.lastBlock.changes.length).toBeGreaterThan(0);
    for (const c of b2.program.lastBlock.changes) expect(c.from).not.toBe(c.to);
    const why = (await call('GET', '/v1/me/plan/why')).json;
    expect(why.block).toBe(2);
    expect(why.rotation.length).toBeGreaterThan(0);
    // Only accessories rotate in block 2, and each rotated item names what it replaces.
    const rotated = b2.workout.items.filter((i: { rotatedFrom: string | null }) => i.rotatedFrom);
    for (const i of rotated) {
      expect(i.role).toBe('accessory');
      expect(i.rotatedFrom).not.toBe(i.name);
    }
    // Starting keeps the rotated exercises in the saved workout.
    const start = (await call('POST', `/v1/me/days/${b2.localDate}/start`, {})).json;
    const active = (await call('GET', '/v1/me/today')).json;
    expect(active.workout.id).toBe(start.workoutId);
    expect(active.workout.items.map((i: { exerciseId: string }) => i.exerciseId)).toEqual(b2.workout.items.map((i: { exerciseId: string }) => i.exerciseId));
  });
});
