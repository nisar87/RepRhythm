import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';
import { getCatalog } from '../src/catalog.js';

type View = { localDate: string; workout: { items: { key: string; exerciseId: string }[] } | null };

describe('This hurts offers a different movement first (UX audit B3)', () => {
  it('no replacement shares the sore exercise’s main pattern when another fits', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const t = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    const cat = await getCatalog(h.env);
    let checked = 0;
    for (const it of t.workout!.items) {
      const r = await h.call('GET', `/v1/me/days/${t.localDate}/pain-options?itemKey=${it.key}`, { token: acc.token });
      const opts = (r.json as { options: { id: string }[] }).options;
      const p = cat.view.get(it.exerciseId)!.patterns[0];
      const same = opts.filter((o) => cat.view.get(o.id)!.patterns.includes(p!));
      if (same.length < opts.length) expect(same.length).toBe(0);
      checked++;
    }
    expect(checked).toBeGreaterThan(2);
  });
});
