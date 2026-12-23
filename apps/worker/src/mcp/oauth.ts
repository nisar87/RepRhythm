/**
 * OAuth 2.1 for the AI assistant connector (D-45): what Claude, ChatGPT and other MCP clients
 * use to connect to one person's RepRhythm.
 *
 * - Discovery: protected-resource (RFC 9728) and authorization-server (RFC 8414) metadata.
 * - Apps register themselves (RFC 7591), but only with redirect addresses on an allowlist
 *   (Claude, ChatGPT, and loopback for desktop and command-line tools), so a stranger's site
 *   can't collect a connection.
 * - The person signs in on our own page with their RepRhythm number (same guess limits as the
 *   app) and allows the app. PKCE (S256) is required for every client.
 * - Codes are single-use (10 min). Access tokens last 1 hour; refresh tokens 60 days, rotated
 *   on every use. All stored hashed. Disconnecting in Settings, or turning the connector off,
 *   stops every token at once.
 */
import { Hono, type Context } from 'hono';
import { isValidAccountNumber, normalizeAccountNumber } from '@reprhythm/contracts';
import type { AppEnv, Env } from '../env.js';
import { claimGuess, ipKey, MAX_FAILURES_GLOBAL_HOUR, MAX_FAILURES_PER_IP_HOUR, numberHash, releaseGuess } from '../auth.js';
import { consume, hourWindow } from '../ratelimit.js';
import { newId, nowIso, randomToken, sha256Hex } from '../util.js';

export const ACCESS_TTL_S = 3600;
export const REFRESH_TTL_S = 60 * 86_400;
const CODE_TTL_S = 600;
export const SCOPE = 'reprhythm';

/** Hosts an app may send the person back to after they allow it. */
const REDIRECT_HOSTS = ['claude.ai', 'claude.com', 'chatgpt.com', 'chat.openai.com', 'platform.openai.com'];

export function redirectAllowed(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.hash || u.username || u.password) return false;
  if (u.protocol === 'http:') return u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '[::1]';
  if (u.protocol !== 'https:') return false;
  return REDIRECT_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
}

export const originOf = (c: Context<AppEnv>) => new URL(c.req.url).origin;

const b64url = (buf: ArrayBuffer) => {
  let s = '';
  for (const x of new Uint8Array(buf)) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export async function pkceS256(verifier: string): Promise<string> {
  return b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
}

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

const cors = (c: Context<AppEnv>) => {
  c.header('access-control-allow-origin', '*');
  c.header('access-control-allow-methods', 'GET, POST, OPTIONS');
  c.header('access-control-allow-headers', 'authorization, content-type, mcp-protocol-version, mcp-session-id');
  c.header('access-control-expose-headers', 'www-authenticate, mcp-session-id');
  c.header('cache-control', 'no-store');
};

function oauthError(c: Context<AppEnv>, status: 400 | 401 | 429, error: string, description: string) {
  cors(c);
  return c.json({ error, error_description: description }, status);
}

interface ClientRow { id: string; name: string; redirect_uris: string; secret_hash: string | null }

async function clientById(env: Env, id: string): Promise<ClientRow | null> {
  if (!id || id.length > 80) return null;
  return env.DB.prepare('SELECT id, name, redirect_uris, secret_hash FROM oauth_clients WHERE id = ?').bind(id).first<ClientRow>();
}

export const oauthRoutes = new Hono<AppEnv>();

const preflight = (c: Context<AppEnv>) => {
  cors(c);
  return c.body(null, 204);
};
oauthRoutes.options('/.well-known/*', preflight);
oauthRoutes.options('/oauth/*', preflight);

const protectedResource = (c: Context<AppEnv>) => {
  cors(c);
  const o = originOf(c);
  return c.json({ resource: `${o}/mcp`, authorization_servers: [o], scopes_supported: [SCOPE], bearer_methods_supported: ['header'], resource_name: 'RepRhythm' });
};
oauthRoutes.get('/.well-known/oauth-protected-resource', protectedResource);
oauthRoutes.get('/.well-known/oauth-protected-resource/mcp', protectedResource);

const serverMetadata = (c: Context<AppEnv>) => {
  cors(c);
  const o = originOf(c);
  return c.json({
    issuer: o,
    authorization_endpoint: `${o}/oauth/authorize`,
    token_endpoint: `${o}/oauth/token`,
    registration_endpoint: `${o}/oauth/register`,
    revocation_endpoint: `${o}/oauth/revoke`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none', 'client_secret_post', 'client_secret_basic'],
    scopes_supported: [SCOPE],
  });
};
oauthRoutes.get('/.well-known/oauth-authorization-server', serverMetadata);
oauthRoutes.get('/.well-known/oauth-authorization-server/mcp', serverMetadata);

/** Dynamic client registration. Rate limited; redirect addresses must be on the allowlist. */
oauthRoutes.post('/oauth/register', async (c) => {
  const ip = await sha256Hex(`ip:${ipKey(c.req.header('cf-connecting-ip'))}`);
  if (!(await consume(c.env.DB, `rl:reg:${ip.slice(0, 32)}`, hourWindow(), 20)) || !(await consume(c.env.DB, 'rl:reg:all', hourWindow(), 200))) {
    return oauthError(c, 429, 'temporarily_unavailable', 'Too many registrations. Try again later.');
  }
  const body = (await c.req.json().catch(() => null)) as { redirect_uris?: unknown; client_name?: unknown; token_endpoint_auth_method?: unknown } | null;
  const uris = Array.isArray(body?.redirect_uris) ? body!.redirect_uris.filter((u): u is string => typeof u === 'string' && u.length <= 500) : [];
  if (uris.length === 0 || uris.length > 10) return oauthError(c, 400, 'invalid_redirect_uri', 'Give one to ten redirect addresses.');
  const bad = uris.find((u) => !redirectAllowed(u));
  if (bad) return oauthError(c, 400, 'invalid_redirect_uri', 'RepRhythm connects only to Claude, ChatGPT, or an app on this computer.');
  const name = (typeof body?.client_name === 'string' ? body.client_name : 'AI assistant').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'AI assistant';
  const method = body?.token_endpoint_auth_method === 'client_secret_post' || body?.token_endpoint_auth_method === 'client_secret_basic' ? body.token_endpoint_auth_method : 'none';
  const id = newId('cl_');
  const secret = method === 'none' ? null : randomToken();
  const now = nowIso();
  await c.env.DB.prepare('INSERT INTO oauth_clients (id, name, redirect_uris, secret_hash, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(id, name, JSON.stringify(uris), secret ? await sha256Hex(secret) : null, now).run();
  cors(c);
  return c.json({
    client_id: id,
    client_id_issued_at: Math.floor(Date.parse(now) / 1000),
    client_name: name,
    redirect_uris: uris,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: method,
    ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
  }, 201);
});

interface AuthorizeParams { clientId: string; redirectUri: string; state: string; challenge: string }

/** Checks what can be checked before the person is involved. A bad client or address never redirects. */
async function readAuthorize(env: Env, q: Record<string, string | undefined>): Promise<{ ok: true; p: AuthorizeParams; client: ClientRow } | { ok: false; message: string; redirect?: string }> {
  const client = await clientById(env, q.client_id ?? '');
  if (!client) return { ok: false, message: 'This app isn’t registered with RepRhythm. Remove the connector in your AI app and add it again.' };
  const uris = JSON.parse(client.redirect_uris) as string[];
  const redirectUri = q.redirect_uri ?? (uris.length === 1 ? uris[0]! : '');
  if (!uris.includes(redirectUri)) return { ok: false, message: 'The app asked to return to an address it didn’t register.' };
  const back = (error: string) => {
    const u = new URL(redirectUri);
    u.searchParams.set('error', error);
    if (q.state) u.searchParams.set('state', q.state);
    return u.toString();
  };
  if (q.response_type !== 'code') return { ok: false, message: 'Unsupported request.', redirect: back('unsupported_response_type') };
  if (!q.code_challenge || q.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(q.code_challenge)) return { ok: false, message: 'The app must use PKCE (S256).', redirect: back('invalid_request') };
  return { ok: true, client, p: { clientId: client.id, redirectUri, state: (q.state ?? '').slice(0, 500), challenge: q.code_challenge } };
}

// No form-action: browsers apply it to every redirect after the form, so the AI app's own
// onward hop (to its app or another page) would be blocked and leave the person on this page.
// The form only posts here, the page runs no script, and the redirect goes only to a registered address.
function page(c: Context<AppEnv>, body: string, status: 200 | 400 | 401 | 403 | 429 = 200) {
  c.header('content-security-policy', `default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'`);
  c.header('x-frame-options', 'DENY');
  c.header('cache-control', 'no-store');
  c.header('referrer-policy', 'no-referrer');
  return c.html(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect to RepRhythm</title>
<style>
*{box-sizing:border-box}body{margin:0;font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#F3F5F9;color:#0A1B33;display:flex;justify-content:center;padding:24px 16px}
.card{width:100%;max-width:420px;background:#fff;border:1px solid #E3E8EF;border-radius:18px;padding:22px;box-shadow:0 6px 24px rgba(10,27,51,.08)}
.brand{font-weight:900;letter-spacing:.08em;text-transform:uppercase;font-size:.78rem;color:#1A52F0}
h1{font-size:1.35rem;margin:6px 0 4px;line-height:1.25}p{margin:6px 0;color:#55627A}
ul{list-style:none;padding:0;margin:14px 0}li{display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-bottom:1px solid #E3E8EF;font-size:.95rem}li:last-child{border:0}
li b{flex:0 0 26px;height:26px;border-radius:8px;display:grid;place-items:center;background:#E6EEFB;color:#1A52F0;font-size:.8rem}
label{display:block;font-weight:700;margin:14px 0 6px}input[type=text]{width:100%;font-size:1.4rem;letter-spacing:.2em;padding:12px 14px;border:1.5px solid #C9D2DF;border-radius:12px;text-align:center}
.row{display:flex;gap:10px;margin-top:16px}button{flex:1;min-height:50px;border-radius:12px;border:0;font-size:1rem;font-weight:800;cursor:pointer}
.go{background:#FFC629;color:#0A1B33}.no{background:#E8EDF5;color:#0A1B33}.err{background:#FFF4D1;border-radius:10px;padding:10px 12px;color:#6B4A00;margin-top:12px}
.small{font-size:.82rem}
</style></head><body><main class="card">${body}</main></body></html>`, status);
}

function consentPage(c: Context<AppEnv>, client: ClientRow, p: AuthorizeParams, error?: string) {
  const hidden = (n: string, v: string) => `<input type="hidden" name="${n}" value="${esc(v)}">`;
  return page(c, `<div class="brand">RepRhythm</div>
<h1>Connect ${esc(client.name)}?</h1>
<p>It will be able to:</p>
<ul>
<li><b>1</b><span>Read your plan, workouts, progress, body logs and food targets</span></li>
<li><b>2</b><span>Change your plan: days, time, place, focus, exercises, pain and limits. The app checks every change, and you can undo it in Settings.</span></li>
</ul>
<p class="small">Returns to <b>${esc(new URL(p.redirectUri).host)}</b>. Disconnect any time in RepRhythm → Settings.</p>
<form method="post" action="/oauth/authorize" autocomplete="off">
${hidden('client_id', p.clientId)}${hidden('redirect_uri', p.redirectUri)}${hidden('state', p.state)}${hidden('code_challenge', p.challenge)}${hidden('code_challenge_method', 'S256')}${hidden('response_type', 'code')}
<label for="n">Your RepRhythm number</label>
<input id="n" name="number" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="9" placeholder="••• •••" required autofocus>
${error ? `<div class="err" role="alert">${esc(error)}</div>` : ''}
<div class="row"><button class="no" name="decision" value="deny" formnovalidate>Cancel</button><button class="go" name="decision" value="allow">Allow</button></div>
</form>`, error ? 400 : 200);
}

oauthRoutes.get('/oauth/authorize', async (c) => {
  const r = await readAuthorize(c.env, c.req.query());
  if (!r.ok) return r.redirect ? c.redirect(r.redirect, 302) : page(c, `<div class="brand">RepRhythm</div><h1>Can’t connect</h1><p>${esc(r.message)}</p>`, 400);
  return consentPage(c, r.client, r.p);
});

oauthRoutes.post('/oauth/authorize', async (c) => {
  const form = Object.fromEntries([...(await c.req.formData()).entries()].map(([k, v]) => [k, typeof v === 'string' ? v : ''])) as Record<string, string>;
  const r = await readAuthorize(c.env, form);
  if (!r.ok) return r.redirect ? c.redirect(r.redirect, 302) : page(c, `<div class="brand">RepRhythm</div><h1>Can’t connect</h1><p>${esc(r.message)}</p>`, 400);
  const { p, client } = r;
  const back = (params: Record<string, string>) => {
    const u = new URL(p.redirectUri);
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    if (p.state) u.searchParams.set('state', p.state);
    u.searchParams.set('iss', originOf(c));
    return c.redirect(u.toString(), 303);
  };
  if (form.decision !== 'allow') return back({ error: 'access_denied' });

  const digits = normalizeAccountNumber(form.number ?? '');
  if (!digits || !isValidAccountNumber(digits)) return consentPage(c, client, p, 'Enter your 6-digit RepRhythm number.');
  // Same guess limits as signing in to the app: a wrong number here counts the same.
  const ipBucket = `ip:${(await sha256Hex(`ip:${ipKey(c.req.header('cf-connecting-ip'))}`)).slice(0, 32)}`;
  if (!(await claimGuess(c.env.DB, ipBucket, MAX_FAILURES_PER_IP_HOUR))) return consentPage(c, client, p, 'Too many attempts. Please wait an hour and try again.');
  if (!(await claimGuess(c.env.DB, 'global', MAX_FAILURES_GLOBAL_HOUR))) {
    await releaseGuess(c.env.DB, [ipBucket]);
    return consentPage(c, client, p, 'Too many attempts. Please wait an hour and try again.');
  }
  const account = await c.env.DB.prepare("SELECT id, ai_enabled FROM accounts WHERE number_hash = ? AND status = 'active'")
    .bind(await numberHash(c.env, digits)).first<{ id: string; ai_enabled: number }>();
  if (!account) return consentPage(c, client, p, 'We couldn’t find that number.');
  await releaseGuess(c.env.DB, [ipBucket, 'global']);
  if (!account.ai_enabled) return consentPage(c, client, p, 'First turn on “AI assistants” in RepRhythm → Settings, then tap Allow again.');

  const open = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM oauth_grants WHERE account_id = ? AND revoked_at IS NULL').bind(account.id).first<{ n: number }>();
  if ((open?.n ?? 0) >= 10) return consentPage(c, client, p, 'You have 10 apps connected. Disconnect one in Settings first.');
  const grantId = newId('gr_');
  const code = randomToken();
  const now = nowIso();
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO oauth_grants (id, account_id, client_id, client_name, created_at) VALUES (?, ?, ?, ?, ?)').bind(grantId, account.id, client.id, client.name, now),
    c.env.DB.prepare('INSERT INTO oauth_codes (code_hash, grant_id, account_id, client_id, redirect_uri, challenge, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(await sha256Hex(code), grantId, account.id, client.id, p.redirectUri, p.challenge, new Date(Date.now() + CODE_TTL_S * 1000).toISOString()),
  ]);
  return back({ code });
});

async function issueTokens(env: Env, grantId: string, accountId: string, clientId: string) {
  const access = randomToken();
  const refresh = randomToken();
  const now = nowIso();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO oauth_tokens (token_hash, kind, grant_id, account_id, client_id, expires_at, created_at) VALUES (?, 'access', ?, ?, ?, ?, ?)")
      .bind(await sha256Hex(access), grantId, accountId, clientId, new Date(Date.now() + ACCESS_TTL_S * 1000).toISOString(), now),
    env.DB.prepare("INSERT INTO oauth_tokens (token_hash, kind, grant_id, account_id, client_id, expires_at, created_at) VALUES (?, 'refresh', ?, ?, ?, ?, ?)")
      .bind(await sha256Hex(refresh), grantId, accountId, clientId, new Date(Date.now() + REFRESH_TTL_S * 1000).toISOString(), now),
    // Spent and expired tokens of this connection are no longer needed.
    env.DB.prepare('DELETE FROM oauth_tokens WHERE grant_id = ? AND (expires_at < ? OR revoked_at IS NOT NULL)').bind(grantId, now),
  ]);
  return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL_S, refresh_token: refresh, scope: SCOPE };
}

/** Client authentication: public clients send only client_id; confidential ones their secret too. */
async function authClient(c: Context<AppEnv>, form: Record<string, string>): Promise<ClientRow | null> {
  let id = form.client_id ?? '';
  let secret = form.client_secret ?? '';
  const basic = c.req.header('authorization') ?? '';
  if (basic.startsWith('Basic ')) {
    try {
      const [u, s] = atob(basic.slice(6)).split(':');
      id = decodeURIComponent(u ?? '');
      secret = decodeURIComponent(s ?? '');
    } catch {
      return null;
    }
  }
  const client = await clientById(c.env, id);
  if (!client) return null;
  if (client.secret_hash && (await sha256Hex(secret)) !== client.secret_hash) return null;
  return client;
}

oauthRoutes.post('/oauth/token', async (c) => {
  const type = c.req.header('content-type') ?? '';
  const form: Record<string, string> = type.includes('application/json')
    ? Object.fromEntries(Object.entries(((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>).map(([k, v]) => [k, typeof v === 'string' ? v : '']))
    : Object.fromEntries([...(await c.req.formData().catch(() => new FormData())).entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '']));
  const client = await authClient(c, form);
  if (!client) return oauthError(c, 401, 'invalid_client', 'Unknown app.');
  const now = nowIso();

  if (form.grant_type === 'authorization_code') {
    const hash = await sha256Hex(form.code ?? '');
    // Single use: only one request can flip "used".
    const row = await c.env.DB.prepare('UPDATE oauth_codes SET used = 1 WHERE code_hash = ? AND used = 0 RETURNING grant_id, account_id, client_id, redirect_uri, challenge, expires_at')
      .bind(hash).first<{ grant_id: string; account_id: string; client_id: string; redirect_uri: string; challenge: string; expires_at: string }>();
    if (!row || row.client_id !== client.id || row.expires_at < now) return oauthError(c, 400, 'invalid_grant', 'This sign-in expired. Connect again.');
    if (form.redirect_uri && form.redirect_uri !== row.redirect_uri) return oauthError(c, 400, 'invalid_grant', 'Redirect address mismatch.');
    if (!form.code_verifier || (await pkceS256(form.code_verifier)) !== row.challenge) return oauthError(c, 400, 'invalid_grant', 'PKCE check failed.');
    const grant = await c.env.DB.prepare('SELECT 1 AS ok FROM oauth_grants WHERE id = ? AND revoked_at IS NULL').bind(row.grant_id).first();
    if (!grant) return oauthError(c, 400, 'invalid_grant', 'This connection was removed.');
    cors(c);
    return c.json(await issueTokens(c.env, row.grant_id, row.account_id, client.id));
  }

  if (form.grant_type === 'refresh_token') {
    const hash = await sha256Hex(form.refresh_token ?? '');
    // Rotation: the old refresh token works once.
    const row = await c.env.DB.prepare("UPDATE oauth_tokens SET revoked_at = ? WHERE token_hash = ? AND kind = 'refresh' AND revoked_at IS NULL AND expires_at > ? RETURNING grant_id, account_id, client_id")
      .bind(now, hash, now).first<{ grant_id: string; account_id: string; client_id: string }>();
    if (!row || row.client_id !== client.id) return oauthError(c, 400, 'invalid_grant', 'Please connect again.');
    const ok = await c.env.DB.prepare("SELECT 1 AS ok FROM oauth_grants g JOIN accounts a ON a.id = g.account_id WHERE g.id = ? AND g.revoked_at IS NULL AND a.status = 'active' AND a.ai_enabled = 1").bind(row.grant_id).first();
    if (!ok) return oauthError(c, 400, 'invalid_grant', 'This connection was removed or turned off.');
    cors(c);
    return c.json(await issueTokens(c.env, row.grant_id, row.account_id, client.id));
  }
  return oauthError(c, 400, 'unsupported_grant_type', 'Unsupported grant type.');
});

/** RFC 7009: an app can drop its own token. Always 200. */
oauthRoutes.post('/oauth/revoke', async (c) => {
  const form = Object.fromEntries([...(await c.req.formData().catch(() => new FormData())).entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '']));
  const client = await authClient(c, form);
  if (client && form.token) await c.env.DB.prepare('UPDATE oauth_tokens SET revoked_at = ? WHERE token_hash = ? AND client_id = ?').bind(nowIso(), await sha256Hex(form.token), client.id).run();
  cors(c);
  return c.body(null, 200);
});

export interface McpCaller { accountId: string; grantId: string; clientName: string }

/** The connection behind an access token, or null. Checks the connection is live and the person still allows assistants. */
export async function callerFor(env: Env, token: string): Promise<McpCaller | null> {
  if (token.length < 20) return null;
  const row = await env.DB.prepare(
    `SELECT t.account_id, t.grant_id, g.client_name, g.last_used_at FROM oauth_tokens t
       JOIN oauth_grants g ON g.id = t.grant_id JOIN accounts a ON a.id = t.account_id
      WHERE t.token_hash = ? AND t.kind = 'access' AND t.revoked_at IS NULL AND t.expires_at > ?
        AND g.revoked_at IS NULL AND a.status = 'active' AND a.ai_enabled = 1`,
  ).bind(await sha256Hex(token), nowIso()).first<{ account_id: string; grant_id: string; client_name: string; last_used_at: string | null }>();
  if (!row) return null;
  if (!row.last_used_at || Date.now() - Date.parse(row.last_used_at) > 600_000) {
    await env.DB.prepare('UPDATE oauth_grants SET last_used_at = ? WHERE id = ?').bind(nowIso(), row.grant_id).run();
  }
  return { accountId: row.account_id, grantId: row.grant_id, clientName: row.client_name };
}

/** Cron: forget expired codes and tokens. */
export async function pruneOAuth(db: D1Database): Promise<void> {
  const now = nowIso();
  await db.batch([
    db.prepare('DELETE FROM oauth_codes WHERE expires_at < ?').bind(now),
    db.prepare('DELETE FROM oauth_tokens WHERE expires_at < ?').bind(now),
  ]);
}
