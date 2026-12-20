import { describe, expect, it } from 'vitest';
import { addDays, isoWeekday } from '@reprhythm/planning';
import { harness, onboarded } from './helpers/harness.js';

describe('schedule check-in on Today', () => {
  it('trained 3 of 7 planned days for three weeks: offered, then applied only on confirm', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const first = (await h.call('GET', '/v1/me/today', { token: acc.token })).json;
    expect(first.checkIn).toBeNull();
    const today: string = first.localDate;
    const prog = h.db.sqlite.prepare("SELECT id FROM programs WHERE account_id = ? AND status = 'active'").get(acc.id) as { id: string } | undefined
      ?? (h.db.sqlite.prepare('SELECT id FROM programs WHERE account_id = ? ORDER BY created_at DESC').get(acc.id) as { id: string });
    h.db.sqlite.prepare('UPDATE programs SET start_date = ? WHERE id = ?').run(addDays(today, -40), prog.id);
    const ins = h.db.sqlite.prepare("INSERT INTO workouts (id, account_id, program_id, local_date, time_zone, slot_index, status, revision, snapshot, one_tap, created_at, updated_at) VALUES (?, ?, ?, ?, 'UTC', 0, 'completed', 1, '{}', 1, ?, ?)");
    for (let i = 1; i <= 21; i++) {
      const d = addDays(today, -i);
      if ([0, 2, 4].includes(isoWeekday(d))) ins.run(`w_${i}`, acc.id, prog.id, d, d, d);
    }
    const view = (await h.call('GET', '/v1/me/today', { token: acc.token })).json;
    expect(view.checkIn?.kind).toBe('fewer');
    expect(view.checkIn.suggested).toEqual([0, 2, 4]);
    // Nothing changed yet.
    expect((await h.call('GET', '/v1/me/profile', { token: acc.token })).json.profile.weekdays).toHaveLength(7);

    const res = await h.call('POST', '/v1/me/profile/schedule', { token: acc.token, body: { weekdays: view.checkIn.suggested, expectedRevision: view.checkIn.profileRevision } });
    expect(res.status).toBe(200);
    expect((await h.call('GET', '/v1/me/profile', { token: acc.token })).json.profile.weekdays).toEqual([0, 2, 4]);
    expect((await h.call('GET', '/v1/me/today', { token: acc.token })).json.checkIn).toBeNull();
    // A stale revision is a conflict, not a silent overwrite.
    expect((await h.call('POST', '/v1/me/profile/schedule', { token: acc.token, body: { weekdays: [1], expectedRevision: view.checkIn.profileRevision } })).status).toBe(409);
  });
});
