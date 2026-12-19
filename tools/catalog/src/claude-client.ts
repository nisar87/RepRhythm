/**
 * Minimal fetch-based Claude Messages API client for dev-time catalog work.
 *
 * Routing (first match wins):
 *  1. ANTHROPIC_API_KEY set  → POST https://api.anthropic.com/v1/messages (x-api-key)
 *  2. CLAUDE_PROXY_URL set   → POST ${CLAUDE_PROXY_URL} with `x-dev-key: $DEV_TOOLS_KEY`
 *     (admin-only, staging-only Worker route that forwards to Anthropic; D-08)
 *
 * Model: $CLAUDE_MODEL (default claude-opus-5-5). Effort: $CLAUDE_EFFORT (default high).
 *
 * Only catalog content is ever sent: callers pass exercise records and
 * vocabulary, never account, profile or workout data. `assertCatalogOnly`
 * enforces that on the outgoing payload.
 *
 * No SDK dependency on purpose (tools/catalog avoids new deps). If the request
 * shape needs adjusting, everything API-specific lives in `buildRequestBody`
 * and `extractJson`.
 */
import { z } from 'zod';

export const DEFAULT_MODEL = 'claude-opus-5-5';
const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';

export interface ClaudeConfig {
  mode: 'direct' | 'proxy';
  url: string;
  headers: Record<string, string>;
  model: string;
  effort: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  /** Server-side refusal fallbacks (direct API only unless CLAUDE_FALLBACKS=1). */
  fallbacks: boolean;
}

export class ClaudeConfigError extends Error {}
export class ClaudeResponseError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly body?: unknown,
  ) {
    super(message);
  }
}

export function resolveConfig(env: NodeJS.ProcessEnv = process.env): ClaudeConfig {
  const model = env.CLAUDE_MODEL || DEFAULT_MODEL;
  const effort = (env.CLAUDE_EFFORT as ClaudeConfig['effort']) || 'high';
  if (env.ANTHROPIC_API_KEY) {
    return {
      mode: 'direct',
      url: ANTHROPIC_URL,
      headers: {
        'content-type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': env.ANTHROPIC_VERSION || '2023-06-01',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
      },
      model,
      effort,
      fallbacks: env.CLAUDE_FALLBACKS !== '0',
    };
  }
  if (env.CLAUDE_PROXY_URL) {
    if (!env.DEV_TOOLS_KEY) throw new ClaudeConfigError('CLAUDE_PROXY_URL is set but DEV_TOOLS_KEY is missing');
    return {
      mode: 'proxy',
      url: env.CLAUDE_PROXY_URL,
      headers: { 'content-type': 'application/json', 'x-dev-key': env.DEV_TOOLS_KEY },
      model,
      effort,
      // The proxy may not forward beta headers; only opt in when it does.
      fallbacks: env.CLAUDE_FALLBACKS === '1',
    };
  }
  throw new ClaudeConfigError('Set ANTHROPIC_API_KEY (direct) or CLAUDE_PROXY_URL + DEV_TOOLS_KEY (staging proxy).');
}

/** Config for --dry-run: never throws, never holds secrets. */
export function dryRunConfig(env: NodeJS.ProcessEnv = process.env): ClaudeConfig {
  return {
    mode: env.ANTHROPIC_API_KEY ? 'direct' : 'proxy',
    url: env.ANTHROPIC_API_KEY ? ANTHROPIC_URL : env.CLAUDE_PROXY_URL || '(CLAUDE_PROXY_URL unset)',
    headers: {},
    model: env.CLAUDE_MODEL || DEFAULT_MODEL,
    effort: (env.CLAUDE_EFFORT as ClaudeConfig['effort']) || 'high',
    fallbacks: false,
  };
}

// ---------------------------------------------------------------------------
// JSON schema for structured outputs
// ---------------------------------------------------------------------------

/**
 * Keywords structured outputs may not accept. Constraints are still enforced
 * locally with zod after the response arrives, and stated in the prompt.
 */
const STRIP_KEYS = new Set([
  '$schema',
  'default',
  'minLength',
  'maxLength',
  'maxItems',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'pattern',
  'format',
  'multipleOf',
]);

export function sanitizeSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(sanitizeSchema);
  if (!node || typeof node !== 'object') return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (STRIP_KEYS.has(k)) continue;
    if (k === 'minItems' && typeof v === 'number' && v > 1) continue;
    out[k] = sanitizeSchema(v);
  }
  if (out.type === 'object') out.additionalProperties = false;
  return out;
}

export function jsonSchemaFor(schema: z.ZodType): Record<string, unknown> {
  return sanitizeSchema(z.toJSONSchema(schema, { io: 'output', unrepresentable: 'any' })) as Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Request / response
// ---------------------------------------------------------------------------

export interface StructuredRequest {
  system: string;
  user: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
}

/** The one place that knows the Messages API request shape. */
export function buildRequestBody(cfg: ClaudeConfig, req: StructuredRequest): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: cfg.model,
    max_tokens: req.maxTokens ?? 16000,
    system: req.system,
    messages: [{ role: 'user', content: req.user }],
    // Structured outputs: constrain the reply to `schema`. (Older docs used a
    // top-level `output_format`; the current field is output_config.format.)
    // Thinking is left at the model default (adaptive on Opus 5.5).
    output_config: {
      effort: cfg.effort,
      format: { type: 'json_schema', schema: req.schema },
    },
  };
  if (cfg.fallbacks) body.fallbacks = 'default';
  return body;
}

interface MessagesResponse {
  model?: string;
  stop_reason?: string;
  stop_details?: { category?: string | null; explanation?: string } | null;
  content?: Array<{ type: string; text?: string }>;
  usage?: { input_tokens?: number; output_tokens?: number };
  error?: { type?: string; message?: string };
}

export function extractJson(res: MessagesResponse): unknown {
  if (res.stop_reason === 'refusal') {
    throw new ClaudeResponseError(`refused (${res.stop_details?.category ?? 'unknown'}): ${res.stop_details?.explanation ?? ''}`);
  }
  if (res.stop_reason === 'max_tokens') throw new ClaudeResponseError('response hit max_tokens; reduce batch size');
  const text = (res.content ?? [])
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text)
    .join('');
  if (!text) throw new ClaudeResponseError('no text content in response', undefined, res);
  try {
    return JSON.parse(text);
  } catch {
    throw new ClaudeResponseError('response was not valid JSON', undefined, text.slice(0, 500));
  }
}

/** Keys that must never appear in an outgoing payload (personal / account data). */
const FORBIDDEN_KEYS = /^(account|accountNumber|userId|user_id|profile|email|phone|sessionToken|workouts?|history|bodyweightKg|age|dob|injur(y|ies)|medical)$/i;

export function assertCatalogOnly(value: unknown, path = '$'): void {
  if (Array.isArray(value)) return value.forEach((v, i) => assertCatalogOnly(v, `${path}[${i}]`));
  if (!value || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.test(k)) throw new Error(`refusing to send non-catalog field ${path}.${k}`);
    assertCatalogOnly(v, `${path}.${k}`);
  }
}

/** Rough token estimate for dry runs (~3.5 chars/token for English + JSON). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3.5);
}

export interface CallResult<T> {
  data: T;
  model: string;
  usage?: MessagesResponse['usage'];
}

export async function callStructured<T>(
  cfg: ClaudeConfig,
  req: StructuredRequest,
  validator: z.ZodType<T>,
  fetchImpl: typeof fetch = fetch,
): Promise<CallResult<T>> {
  const body = buildRequestBody(cfg, req);
  const res = await fetchImpl(cfg.url, { method: 'POST', headers: cfg.headers, body: JSON.stringify(body) });
  const text = await res.text();
  let json: MessagesResponse;
  try {
    json = JSON.parse(text) as MessagesResponse;
  } catch {
    throw new ClaudeResponseError(`HTTP ${res.status}: non-JSON response`, res.status, text.slice(0, 500));
  }
  if (!res.ok) throw new ClaudeResponseError(`HTTP ${res.status}: ${json.error?.message ?? 'request failed'}`, res.status, json);
  const parsed = validator.safeParse(extractJson(json));
  if (!parsed.success) {
    throw new ClaudeResponseError(
      `response failed validation: ${parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
      res.status,
    );
  }
  return { data: parsed.data, model: json.model ?? cfg.model, usage: json.usage };
}
