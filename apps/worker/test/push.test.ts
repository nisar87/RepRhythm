import { afterEach, describe, expect, it, vi } from 'vitest';
import { createECDH, createPublicKey, randomBytes, verify } from 'node:crypto';
// Independent decoder (the one the web-push library uses).
// @ts-expect-error no types
import ece from 'http_ece';
import { b64urlEncode, encryptPayload, isPushEndpoint, sendPush, vapidAuthorization, vapidPublicKey } from '../src/push.js';

describe('web push', () => {
  it('payload decrypts with an independent aes128gcm implementation', async () => {
    const ua = createECDH('prime256v1');
    ua.generateKeys();
    const auth = randomBytes(16);
    const sub = { p256dh: b64urlEncode(ua.getPublicKey()), auth: b64urlEncode(auth) };
    const text = JSON.stringify({ title: 'RepRhythm', body: 'Today’s workout is ready when you are.' });
    const body = await encryptPayload(sub, new TextEncoder().encode(text));
    const out = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ua, authSecret: auth });
    expect(out.toString('utf8')).toBe(text);
  });

  it('VAPID token is a valid ES256 JWT for the push origin', async () => {
    const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const jwk = (await crypto.subtle.exportKey('jwk', kp.privateKey)) as JsonWebKey;
    const header = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc', { privateJwk: jwk, subject: 'https://example.test' }, Date.UTC(2026, 11, 21));
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header)!;
    expect(m).toBeTruthy();
    const claims = JSON.parse(Buffer.from(m[2]!, 'base64url').toString());
    expect(claims).toEqual({ aud: 'https://fcm.googleapis.com', exp: Date.UTC(2026, 11, 21) / 1000 + 43200, sub: 'https://example.test' });
    expect(m[4]).toBe(vapidPublicKey(jwk));
    const pub = createPublicKey({ key: { ...jwk, d: undefined, key_ops: undefined } as never, format: 'jwk' });
    const ok = verify('sha256', Buffer.from(`${m[1]}.${m[2]}`), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3]!, 'base64url'));
    expect(ok).toBe(true);
  });
});

describe('push endpoint allowlist', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com/wp/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://eu-west.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
    'https://web.push.apple.com/abc',
    'https://FCM.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com:443/fcm/send/abc',
  ])('accepts %s', (u) => expect(isPushEndpoint(u)).toBe(true));

  it.each([
    'http://fcm.googleapis.com/fcm/send/abc', // not https
    'https://fcm.googleapis.com:8443/fcm/send/abc', // odd port
    'https://user:pw@fcm.googleapis.com/fcm/send/abc', // credentials
    'https://evil.example.com/fcm/send/abc',
    'https://fcm.googleapis.com.evil.example/abc', // suffix trick
    'https://notify.windows.com/abc', // bare suffix
    'https://push.services.mozilla.com/abc', // bare suffix
    'https://evilpush.services.mozilla.com.example/abc',
    'https://xnotify.windows.com.attacker.net/abc',
    'https://localhost/abc',
    'https://127.0.0.1/abc',
    'https://10.0.0.1/abc',
    'https://172.16.0.1/abc',
    'https://[::1]/abc',
    'https://169.254.169.254/latest/meta-data',
    'https://metadata.google.internal/abc',
    'not a url',
  ])('refuses %s', (u) => expect(isPushEndpoint(u)).toBe(false));

  it('allows plain-http 127.0.0.1 only when local mode is on (test environment)', () => {
    expect(isPushEndpoint('http://127.0.0.1:9000/push')).toBe(false);
    expect(isPushEndpoint('http://127.0.0.1:9000/push', true)).toBe(true);
    expect(isPushEndpoint('http://localhost:9000/push', true)).toBe(false);
  });
});

describe('sendPush', () => {
  afterEach(() => vi.unstubAllGlobals());
  const ua = () => {
    const k = createECDH('prime256v1');
    k.generateKeys();
    return { p256dh: b64urlEncode(k.getPublicKey()), auth: b64urlEncode(randomBytes(16)) };
  };
  const vapid = async () => {
    const kp = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    return { privateJwk: (await crypto.subtle.exportKey('jwk', kp.privateKey)) as JsonWebKey, subject: 'https://example.test' };
  };

  it('never follows redirects and treats one as a failure', async () => {
    const seen: RequestInit[] = [];
    vi.stubGlobal('fetch', async (_u: string, init: RequestInit) => {
      seen.push(init);
      return new Response(null, { status: 302, headers: { location: 'https://169.254.169.254/' } });
    });
    const out = await sendPush({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', ...ua() }, { title: 't' }, await vapid());
    expect(out).toBe('failed');
    expect(seen).toHaveLength(1);
    expect(seen[0]!.redirect).toBe('manual');
  });

  it('does not call a host outside the allowlist', async () => {
    let called = false;
    vi.stubGlobal('fetch', async () => {
      called = true;
      return new Response(null, { status: 201 });
    });
    expect(await sendPush({ endpoint: 'https://attacker.example/push', ...ua() }, { title: 't' }, await vapid())).toBe('gone');
    expect(called).toBe(false);
  });

  it('maps push service answers', async () => {
    for (const [status, want] of [[201, 'sent'], [404, 'gone'], [410, 'gone'], [500, 'failed']] as const) {
      vi.stubGlobal('fetch', async () => new Response(null, { status }));
      expect(await sendPush({ endpoint: 'https://web.push.apple.com/abc', ...ua() }, { title: 't' }, await vapid())).toBe(want);
    }
  });
});
