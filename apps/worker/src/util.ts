import type { Context } from 'hono';
import type { ErrorCode } from '@reprhythm/contracts';
import type { AppEnv } from './env.js';

export class ApiFailure extends Error {
  constructor(public status: number, public code: ErrorCode, message: string, public retryAfterSeconds?: number) {
    super(message);
  }
}

export const fail = (status: number, code: ErrorCode, message: string, retryAfterSeconds?: number): never => {
  throw new ApiFailure(status, code, message, retryAfterSeconds);
};

export function errorResponse(c: Context<AppEnv>, err: ApiFailure) {
  return c.json(
    { error: { code: err.code, message: err.message, requestId: c.get('requestId'), ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}) } },
    err.status as 400,
  );
}

export const nowIso = () => new Date().toISOString();

export function newId(prefix = ''): string {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return prefix + [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const enc = new TextEncoder();

export async function sha256Hex(input: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(input));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export async function hmacHex(key: string, input: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, enc.encode(input));
  return [...new Uint8Array(sig)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function randomToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Stable JSON for signatures (sorted keys). */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v);
}

export async function parseBody<T>(c: Context<AppEnv>, schema: { safeParse(v: unknown): { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } } }): Promise<T> {
  const len = Number(c.req.header('content-length') ?? '0');
  if (len > 64_000) fail(413, 'invalid_input', 'Request too large');
  // Content-Length can be absent (chunked), so check the body itself too.
  const text = await c.req.text();
  if (text.length > 64_000) fail(413, 'invalid_input', 'Request too large');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail(400, 'invalid_input', 'Body must be JSON');
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    const first = r.error.issues[0];
    return fail(400, 'invalid_input', first ? `${first.path.map(String).join('.') || 'body'}: ${first.message}` : 'Invalid input');
  }
  return r.data;
}
