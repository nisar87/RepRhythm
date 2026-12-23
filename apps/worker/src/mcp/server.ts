/**
 * The MCP endpoint (Streamable HTTP, JSON responses, no server-sent stream): POST /mcp with
 * JSON-RPC. Stateless: each request carries its OAuth access token. Tools are in tools.ts.
 */
import { Hono, type Context } from 'hono';
import type { AppEnv, AuthedAccount } from '../env.js';
import { consume, hourWindow } from '../ratelimit.js';
import { callerFor, originOf } from './oauth.js';
import { INSTRUCTIONS, ToolRefusal, toolByName, toolList } from './tools.js';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const CALLS_PER_HOUR = 300;
const WRITES_PER_HOUR = 40;

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any };

const rpcError = (id: Rpc['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
const rpcResult = (id: Rpc['id'], result: unknown) => ({ jsonrpc: '2.0', id: id ?? null, result });

function headers(c: Context<AppEnv>) {
  c.header('access-control-allow-origin', '*');
  c.header('access-control-allow-methods', 'GET, POST, DELETE, OPTIONS');
  c.header('access-control-allow-headers', 'authorization, content-type, mcp-protocol-version, mcp-session-id, last-event-id');
  c.header('access-control-expose-headers', 'www-authenticate, mcp-session-id');
  c.header('cache-control', 'no-store');
}

export const mcpRoutes = new Hono<AppEnv>();

mcpRoutes.options('/mcp', (c) => {
  headers(c);
  return c.body(null, 204);
});

const unauthorized = (c: Context<AppEnv>) => {
  headers(c);
  c.header('www-authenticate', `Bearer resource_metadata="${originOf(c)}/.well-known/oauth-protected-resource", scope="reprhythm"`);
  return c.json({ error: 'invalid_token', error_description: 'Connect RepRhythm again.' }, 401);
};

// No server-sent stream and no sessions: GET and DELETE are not offered.
mcpRoutes.get('/mcp', (c) => {
  headers(c);
  return c.body(null, 405, { allow: 'POST' });
});
mcpRoutes.delete('/mcp', (c) => {
  headers(c);
  return c.body(null, 405, { allow: 'POST' });
});

mcpRoutes.post('/mcp', async (c) => {
  const auth = c.req.header('authorization') ?? '';
  const caller = auth.startsWith('Bearer ') ? await callerFor(c.env, auth.slice(7).trim()) : null;
  if (!caller) return unauthorized(c);
  headers(c);
  const acc = await c.env.DB.prepare('SELECT preferred_name, onboarded_at FROM accounts WHERE id = ?').bind(caller.accountId).first<{ preferred_name: string | null; onboarded_at: string | null }>();
  // Assistants act as an ordinary person: never with reviewer or admin rights.
  const account: AuthedAccount = { id: caller.accountId, preferredName: acc?.preferred_name ?? null, role: 'user', onboardedAt: acc?.onboarded_at ?? null };

  const raw = await c.req.json().catch(() => undefined);
  if (raw === undefined) return c.json(rpcError(null, -32700, 'Parse error'), 400);
  const batch = Array.isArray(raw) ? (raw as Rpc[]).slice(0, 20) : [raw as Rpc];
  const out: unknown[] = [];
  for (const m of batch) {
    const r = await handle(c, account, caller, m);
    if (r) out.push(r);
  }
  if (out.length === 0) return c.body(null, 202);
  return c.json(Array.isArray(raw) ? out : out[0]);
});

async function handle(c: Context<AppEnv>, account: AuthedAccount, caller: NonNullable<Awaited<ReturnType<typeof callerFor>>>, m: Rpc): Promise<unknown | null> {
  if (!m || typeof m !== 'object' || typeof m.method !== 'string') return rpcError(m?.id, -32600, 'Invalid request');
  const isNotification = m.id === undefined;
  switch (m.method) {
    case 'initialize': {
      const asked = typeof m.params?.protocolVersion === 'string' ? m.params.protocolVersion : VERSIONS[0];
      return rpcResult(m.id, {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'reprhythm', title: 'RepRhythm', version: '1.0.0' },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return isNotification ? null : rpcResult(m.id, {});
    case 'tools/list':
      return rpcResult(m.id, { tools: toolList() });
    case 'tools/call': {
      const tool = toolByName.get(String(m.params?.name ?? ''));
      if (!tool) return rpcError(m.id, -32602, `Unknown tool: ${String(m.params?.name ?? '')}`);
      if (!(await consume(c.env.DB, `rl:mcp:${account.id}`, hourWindow(), CALLS_PER_HOUR)) || (tool.write && !(await consume(c.env.DB, `rl:mcpw:${account.id}`, hourWindow(), WRITES_PER_HOUR)))) {
        return rpcResult(m.id, { isError: true, content: [{ type: 'text', text: 'Too many requests this hour. Try again later.' }] });
      }
      const args = tool.input.safeParse(m.params?.arguments ?? {});
      if (!args.success) return rpcResult(m.id, { isError: true, content: [{ type: 'text', text: `Invalid arguments: ${args.error.issues.map((i) => `${i.path.join('.') || 'input'} ${i.message}`).join('; ')}` }] });
      try {
        const result = await tool.run({ env: c.env, exec: c.executionCtx as ExecutionContext, caller, account }, args.data);
        return rpcResult(m.id, { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result && typeof result === 'object' && !Array.isArray(result) ? result : { result } });
      } catch (e) {
        if (e instanceof ToolRefusal) return rpcResult(m.id, { isError: true, content: [{ type: 'text', text: e.message }] });
        // Type only: never arguments, data or tokens.
        console.error(JSON.stringify({ mcp: 'tool_error', tool: tool.name, error: (e as Error).name }));
        return rpcResult(m.id, { isError: true, content: [{ type: 'text', text: 'Something went wrong in RepRhythm. Try again.' }] });
      }
    }
    default:
      if (isNotification || m.method.startsWith('notifications/')) return null;
      if (m.method === 'resources/list') return rpcResult(m.id, { resources: [] });
      if (m.method === 'prompts/list') return rpcResult(m.id, { prompts: [] });
      return rpcError(m.id, -32601, `Method not found: ${m.method}`);
  }
}
