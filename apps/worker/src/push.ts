/**
 * Web Push from a Worker using WebCrypto only:
 * - payload encryption: RFC 8291 (aes128gcm, RFC 8188 single record)
 * - sender identity: VAPID, RFC 8292 (ES256 JWT)
 * Never log endpoints, keys or payloads.
 */
export interface PushSubscriptionKeys { endpoint: string; p256dh: string; auth: string }

const enc = new TextEncoder();

export function b64urlEncode(bytes: ArrayBuffer | Uint8Array): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function b64urlDecode(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}

/** RFC 8291 §3.4 + RFC 8188: returns the full request body. `salt`/`localKeys` are injectable for tests. */
export async function encryptPayload(
  sub: { p256dh: string; auth: string },
  plaintext: Uint8Array,
  opts: { salt?: Uint8Array; localKeys?: CryptoKeyPair } = {},
): Promise<Uint8Array> {
  const uaPublic = b64urlDecode(sub.p256dh);
  const authSecret = b64urlDecode(sub.auth);
  const local = opts.localKeys ?? ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair);
  const asPublic = new Uint8Array((await crypto.subtle.exportKey('raw', local.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey } as unknown as SubtleCryptoDeriveKeyAlgorithm, local.privateKey, 256));

  const prkKey = await hmac(authSecret, ecdhSecret);
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, new Uint8Array([1])));
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([1])))).slice(0, 12);

  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const record = concat(plaintext, new Uint8Array([2])); // last-record delimiter, no padding
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, record));

  const rs = 4096;
  const header = concat(salt, new Uint8Array([(rs >>> 24) & 255, (rs >>> 16) & 255, (rs >>> 8) & 255, rs & 255]), new Uint8Array([asPublic.length]), asPublic);
  return concat(header, ciphertext);
}

export interface Vapid { privateJwk: JsonWebKey; subject: string }

export function vapidPublicKey(jwk: JsonWebKey): string {
  return b64urlEncode(concat(new Uint8Array([4]), b64urlDecode(jwk.x!), b64urlDecode(jwk.y!)));
}

/** RFC 8292 JWT for one push service origin, valid 12 hours. */
export async function vapidAuthorization(endpoint: string, v: Vapid, now = Date.now()): Promise<string> {
  const aud = new URL(endpoint).origin;
  const header = b64urlEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64urlEncode(enc.encode(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: v.subject })));
  const key = await crypto.subtle.importKey('jwk', { ...v.privateJwk, key_ops: ['sign'] }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${header}.${claims}`));
  return `vapid t=${header}.${claims}.${b64urlEncode(sig)}, k=${vapidPublicKey(v.privateJwk)}`;
}

export type PushOutcome = 'sent' | 'gone' | 'failed';

/** Web Push services of the browsers we support (FCM: Chrome/Android, Mozilla: Firefox, WNS: Edge, Apple: Safari). */
const PUSH_HOSTS = new Set(['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com']);
const PUSH_HOST_SUFFIXES = ['.push.services.mozilla.com', '.notify.windows.com'];

export function isPushServiceHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return PUSH_HOSTS.has(h) || PUSH_HOST_SUFFIXES.some((s) => h.endsWith(s) && h.length > s.length && /^[a-z0-9.-]+$/.test(h));
}

/**
 * Only https endpoints on a known push service are accepted (checked at
 * subscribe time and again before every send), so a subscription can never
 * make the Worker call an arbitrary host. `allowLocal` is for the local test
 * environment only.
 */
export function isPushEndpoint(endpoint: string, allowLocal = false): boolean {
  try {
    const u = new URL(endpoint);
    if (allowLocal && u.protocol === 'http:' && u.hostname === '127.0.0.1') return true;
    if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false;
    return isPushServiceHost(u.hostname);
  } catch {
    return false;
  }
}

export async function sendPush(sub: PushSubscriptionKeys, payload: unknown, v: Vapid, opts: { ttlSeconds?: number; allowLocal?: boolean } = {}): Promise<PushOutcome> {
  if (!isPushEndpoint(sub.endpoint, opts.allowLocal)) return 'gone';
  const body = await encryptPayload(sub, enc.encode(JSON.stringify(payload)));
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: { authorization: await vapidAuthorization(sub.endpoint, v), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(opts.ttlSeconds ?? 3 * 3600), urgency: 'normal' },
    body,
    // Never follow a redirect: the next hop would not have been checked.
    redirect: 'manual',
  });
  if (res.status === 404 || res.status === 410) return 'gone';
  return res.ok ? 'sent' : 'failed';
}
