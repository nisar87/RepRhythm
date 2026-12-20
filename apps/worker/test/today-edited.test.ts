/** View workout offers Undo only once today's session differs from the plan. */
import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';

describe('today.edited', () => {
  it('is false for the plan as is, true after a real change, false again after Undo or a change back', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const call = (m: string, p: string, body?: unknown) => h.call(m, p, { token: acc.token, body });
    let today = (await call('GET', '/v1/me/today')).json;
    expect(today.state).toBe('workout');
    expect(today.edited).toBe(false);
    expect(today.readiness).toBe('normal');
    const date = today.localDate;
    const adapt = async (body: Record<string, unknown>) => {
      const rev = (await call('GET', '/v1/me/today')).json.workout.revision;
      const r = await call('POST', `/v1/me/days/${date}/adapt`, { ...body, expectedRevision: rev });
      expect(r.status).toBe(200);
      return r.json;
    };
    const lighter = await adapt({ readiness: 'lighter' });
    expect(lighter.edited).toBe(true);
    // The energy choice comes back explicitly, with a line saying what changed.
    expect(lighter.readiness).toBe('lighter');
    expect(lighter.workout.explanation[0]).toMatch(/^Lighter session/);
    // Back to normal energy: nothing left to undo.
    expect((await adapt({ readiness: 'normal' })).edited).toBe(false);
    expect((await adapt({ minutesCap: 30 })).edited).toBe(true);
    today = (await call('POST', `/v1/me/days/${date}/reset`, {})).json;
    expect(today.edited).toBe(false);
    expect(today.workout.minutesCap).toBeNull();
  });
});
