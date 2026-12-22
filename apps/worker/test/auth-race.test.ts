import { describe, expect, it } from 'vitest';
import { createAccount, ipKey } from '../src/auth.js';
import { harness } from './helpers/harness.js';

describe('sign-in guess limit (final audit H-1)', () => {
  it('guesses sent at once cannot pass the per-IP limit', async () => {
    const h = harness();
    await createAccount(h.env, { role: 'user', label: 'x' });
    const res = await Promise.all(
      Array.from({ length: 40 }, (_, i) => h.call('POST', '/v1/auth/enter', { body: { number: String(100000 + ((i * 7919) % 899999)) }, headers: { 'cf-connecting-ip': '1.2.3.4' } })),
    );
    const wrong = res.filter((r) => r.status === 401).length;
    expect(wrong).toBeLessThanOrEqual(5);
    expect(res.filter((r) => r.status === 429).length).toBe(40 - wrong);
  });

  it('a correct number does not use up a slot, and an IPv6 /64 shares one bucket', async () => {
    const h = harness();
    const { number } = await createAccount(h.env, { role: 'user', label: 'y' });
    for (let i = 0; i < 8; i++) expect((await h.call('POST', '/v1/auth/enter', { body: { number }, headers: { 'cf-connecting-ip': '5.6.7.8' } })).status).toBe(200);
    for (let i = 0; i < 5; i++) await h.call('POST', '/v1/auth/enter', { body: { number: String(300000 + i) }, headers: { 'cf-connecting-ip': `2001:db8:1:2::${i + 1}` } });
    expect((await h.call('POST', '/v1/auth/enter', { body: { number: '300099' }, headers: { 'cf-connecting-ip': '2001:db8:1:2:ffff::9' } })).status).toBe(429);
    expect(ipKey('2001:DB8:1:2:3:4:5:6')).toBe('2001:db8:1:2::/64');
    expect(ipKey('2001:db8::1')).toBe('2001:db8:0:0::/64');
  });
});
