import { describe, expect, it } from 'vitest';
import { createECDH, createPublicKey, randomBytes, verify } from 'node:crypto';
// Independent decoder (the one the web-push library uses).
// @ts-expect-error no types
import ece from 'http_ece';
import { b64urlEncode, encryptPayload, vapidAuthorization, vapidPublicKey } from '../src/push.js';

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
