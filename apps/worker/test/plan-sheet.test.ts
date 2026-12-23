import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';

type Sheet = { sessions: { title: string; weekdays: number[]; minutes: number; items: { name: string; sets: number; pose: unknown }[] }[]; weekdays: number[] };

describe('plan sheet (save or share as PDF)', () => {
  it('lists every session with exercises, and each training day once', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const r = await h.call('GET', '/v1/me/plan/sheet', { token: acc.token });
    expect(r.status).toBe(200);
    const s = r.json as Sheet;
    expect(s.sessions.length).toBeGreaterThan(0);
    for (const x of s.sessions) { expect(x.items.length).toBeGreaterThan(2); expect(x.items.every((i) => i.sets > 0 && i.name)).toBe(true); }
    const days = s.sessions.flatMap((x) => x.weekdays).sort();
    expect(days).toEqual([...s.weekdays].sort());
  });
  it('needs sign-in', async () => {
    const h = harness();
    expect((await h.call('GET', '/v1/me/plan/sheet')).status).toBe(401);
  });
});
