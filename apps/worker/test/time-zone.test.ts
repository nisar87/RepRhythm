import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';

describe('one time zone for today, start, record and reminders', () => {
  it('the profile follows the device zone without bumping the revision', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const before = (await h.call('GET', '/v1/me/profile', { token: acc.token })).json;
    await h.call('PUT', '/v1/me/reminders', { token: acc.token, body: { daily: true, missedPrompt: false, time: '18:00' } });

    const tz = before.profile.timeZone === 'Pacific/Kiritimati' ? 'Pacific/Pago_Pago' : 'Pacific/Kiritimati';
    const view = (await h.call('GET', `/v1/me/today?tz=${encodeURIComponent(tz)}`, { token: acc.token })).json;
    expect(view.timeZone).toBe(tz);

    const after = (await h.call('GET', '/v1/me/profile', { token: acc.token })).json;
    expect(after.profile.timeZone).toBe(tz);
    expect(after.revision).toBe(before.revision);
    // Without ?tz= the same zone (and so the same day) is used.
    expect((await h.call('GET', '/v1/me/today', { token: acc.token })).json.localDate).toBe(view.localDate);

    // The next reminder is 18:00 in the new zone.
    const r = (await h.call('GET', '/v1/me/reminders', { token: acc.token })).json;
    const local = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(r.nextDueAt));
    expect(local).toBe('18:00');
  });
});
