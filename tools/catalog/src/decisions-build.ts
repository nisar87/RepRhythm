/**
 * D-36: builds the pre-decided swap and progression pack by asking Claude through the
 * staging Worker's admin-only build endpoint (the key stays in the Worker's secrets).
 * Every decision is made by one call and checked by an independent review call, then
 * by the planning package's own checks. Progress is saved after every answer, so a run
 * can stop and resume. Nothing about any person is sent: only catalog data, restriction
 * codes and the training guidance.
 *
 *   BASE=https://… OWN_FILE=path pnpm --filter @reprhythm/catalog-tools decisions [swaps|progression|generate] [--limit N] [--concurrency N]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Exercise } from '@reprhythm/contracts';
import {
  checkPack,
  checkProgressionDecision,
  checkSwapChoices,
  fitsRole,
  PROGRESSION_SCENARIOS,
  RESTRICTION_RULES,
  SWAP_CODE_SETS,
  SWAP_SETTINGS,
  swapContextKey,
  type SwapCodes,
  type SwapSetting,
  type DecisionPack,
  type ProgressionDecision,
  type SwapChoice,
  TRAINING_GUIDANCE,
  GUIDANCE_VERSION,
} from '@reprhythm/planning';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const outDir = resolve(root, 'content/decisions');
const catalogFile = resolve(root, 'content/releases/catalog-r333.json');
const catalog = JSON.parse(readFileSync(catalogFile, 'utf8')) as { release: string; records: Exercise[] };
const approved = catalog.records.filter((r) => (r as unknown as { review?: { status?: string } }).review?.status === 'approved');
const byId = new Map(approved.map((r) => [r.id, r]));

const args = process.argv.slice(2);
const mode = args.find((a) => !a.startsWith('--')) ?? 'all';
const opt = (name: string, d: number) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : d;
};
const LIMIT = opt('limit', Infinity);
const sopt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const CONCURRENCY = opt('concurrency', 8);
/** Stop starting new work once this run has spent this many dollars (Opus list prices). */
const BUDGET = opt('budget', 10);
/** Send every call through the Message Batches API (half price, answered within hours). */
const BATCH = args.includes('--batch');
let dollars = 0;
const spent = () => dollars;
/** Opus list prices per million tokens; batches are half price; cache reads 0.1×, writes 1.25× input. */
function charge(u: { inputTokens: number; outputTokens: number; cacheReadTokens?: number; cacheWriteTokens?: number }, batch: boolean) {
  const f = batch ? 0.5 : 1;
  dollars += (f * (u.inputTokens * 4 + (u.cacheReadTokens ?? 0) * 0.4 + (u.cacheWriteTokens ?? 0) * 5 + u.outputTokens * 20)) / 1e6;
}

const SWAP_CONTEXTS = SWAP_SETTINGS.flatMap((setting) => SWAP_CODE_SETS.map((codes) => ({ setting, codes, key: swapContextKey(setting, codes) })));
type SwapCtx = (typeof SWAP_CONTEXTS)[number];

interface Meta { catalogRelease: string; model: string | null; promptVersion: string | null; guidanceVersion: string | null; updatedAt: string }
interface Store<T> { meta: Meta; entries: Record<string, T> }
interface SwapEntry { choices: SwapChoice[]; proposed: SwapChoice[]; issues: string[]; candidates: number; model: string; audit?: string[] }
interface ProgEntry { decision: ProgressionDecision; proposed: ProgressionDecision; issues: string[]; model: string; audit?: string[] }

const load = <T>(name: string): Store<T> => {
  const f = resolve(outDir, name);
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8')) as Store<T>;
  return { meta: { catalogRelease: catalog.release, model: null, promptVersion: null, guidanceVersion: null, updatedAt: new Date().toISOString() }, entries: {} };
};
const save = <T>(name: string, s: Store<T>) => {
  mkdirSync(outDir, { recursive: true });
  s.meta.updatedAt = new Date().toISOString();
  const sorted = Object.fromEntries(Object.entries(s.entries).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(resolve(outDir, name), JSON.stringify({ meta: s.meta, entries: sorted }, null, 1) + '\n');
};

// ---- Staging endpoint -----------------------------------------------------------

const BASE = (process.env.BASE ?? 'https://reprhythm-staging.reprhythm.workers.dev') + '/v1';
let token: string | null = null;
async function signIn() {
  const raw = readFileSync(process.env.OWN_FILE ?? '', 'utf8');
  const number = raw.match(/\b\d{3} ?\d{3}\b/)?.[0];
  if (!number) throw new Error('no owner number in OWN_FILE');
  const r = await fetch(`${BASE}/auth/enter`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ number }) });
  if (!r.ok) throw new Error(`sign-in failed: ${r.status}`);
  token = ((await r.json()) as { token: string }).token;
}
async function signOut() {
  if (!token) return;
  await fetch(`${BASE}/me/sign-out`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: '{}' }).catch(() => undefined);
  token = null;
}

interface Answer<T> { output: T; model: string; promptVersion: string; guidanceVersion: string; inputTokens: number; outputTokens: number; cacheReadTokens?: number; cacheWriteTokens?: number }
let tokensIn = 0;
let tokensOut = 0;
let calls = 0;
async function ask<T>(body: unknown): Promise<Answer<T>> {
  if (spent() >= BUDGET) throw new Error(`budget $${BUDGET} reached`);
  if (BATCH) return queued<T>(body);
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(`${BASE}/admin/decisions/ask`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(240_000) });
      if (r.status === 401) { await signIn(); continue; }
      if (r.ok) {
        const a = (await r.json()) as Answer<T>;
        calls++; tokensIn += a.inputTokens; tokensOut += a.outputTokens; charge(a, false);
        return a;
      }
      const text = (await r.text()).slice(0, 200);
      if (r.status < 500 && r.status !== 429) throw new Error(`ask ${r.status}: ${text}`);
      if (attempt >= 5) throw new Error(`ask ${r.status} after ${attempt} tries: ${text}`);
    } catch (e) {
      if (attempt >= 5 || String(e).includes('ask 4')) throw e;
    }
    await new Promise((res) => setTimeout(res, 5000 * 2 ** attempt));
  }
}

// ---- Batch mode: calls queue up and go out together --------------------------------------

interface Pending { id: string; body: unknown; resolve: (a: Answer<never>) => void; reject: (e: Error) => void }
let queue: Pending[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let seq = 0;
function queued<T>(body: unknown): Promise<Answer<T>> {
  return new Promise((resolve, reject) => {
    queue.push({ id: `r${seq++}`, body, resolve: resolve as never, reject });
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void flush(), 3000); // wait for the workers to queue their calls
  });
}
async function api(method: string, path: string, body?: unknown) {
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(`${BASE}/admin/decisions${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status === 401) { await signIn(); continue; }
    if (r.ok) return r.json() as Promise<Record<string, unknown>>;
    if ((r.status < 500 && r.status !== 429) || attempt >= 5) throw new Error(`${method} ${path} ${r.status}: ${(await r.text()).slice(0, 200)}`);
    await new Promise((res) => setTimeout(res, 5000 * 2 ** attempt));
  }
}
async function flush() {
  timer = null;
  const jobs = queue;
  queue = [];
  for (let i = 0; i < jobs.length; i += 1000) {
    const part = jobs.slice(i, i + 1000);
    try {
      const requests = part.map((j) => {
        const { effort, ...rest } = j.body as { effort?: string };
        return { id: j.id, effort: effort ?? 'high', body: rest };
      });
      const sub = (await api('POST', '/batch', { requests })) as { batchId: string };
      console.log(`  batch ${sub.batchId}: ${part.length} calls submitted`);
      let res: { status: string; results?: { id: string; output?: unknown; error?: string; model?: string; inputTokens?: number; outputTokens?: number; cacheReadTokens?: number; cacheWriteTokens?: number }[]; promptVersion?: string; guidanceVersion?: string };
      for (;;) {
        await new Promise((r) => setTimeout(r, 60_000));
        res = (await api('GET', `/batch/${sub.batchId}`)) as typeof res;
        if (res.status === 'ended') break;
      }
      const byJob = new Map(res.results!.map((r) => [r.id, r]));
      for (const j of part) {
        const r = byJob.get(j.id);
        if (!r || r.error || r.output === undefined) { j.reject(new Error(`batch answer ${r?.error ?? 'missing'}`)); continue; }
        const a = { output: r.output, model: r.model!, promptVersion: res.promptVersion!, guidanceVersion: res.guidanceVersion!, inputTokens: r.inputTokens ?? 0, outputTokens: r.outputTokens ?? 0, cacheReadTokens: r.cacheReadTokens, cacheWriteTokens: r.cacheWriteTokens };
        calls++; tokensIn += a.inputTokens; tokensOut += a.outputTokens; charge(a, true);
        j.resolve(a as never);
      }
    } catch (e) {
      for (const j of part) j.reject(e as Error);
    }
  }
}

// ---- Swaps ---------------------------------------------------------------------------

const compact = (e: Exercise) => ({
  id: e.id,
  name: e.name,
  patterns: e.patterns,
  primaryTargets: e.primaryTargets,
  secondaryTargets: e.secondaryTargets,
  equipment: e.equipment,
  settings: e.settings,
  roles: e.roles,
  level: e.level,
  load: e.load.type,
  mode: e.execution.mode,
  laterality: e.execution.laterality,
  demands: e.demandTags,
  description: e.description,
});

/** Not usable in this context: wrong place, or blocked by one of its restrictions. */
const outOf = (e: Exercise, setting: SwapSetting, codes: SwapCodes) =>
  !e.settings.includes(setting) ||
  codes.some((p) => {
    const rule = RESTRICTION_RULES[p];
    return rule.blocks.some((t) => e.demandTags.includes(t)) || (rule.requiresReviewedTags && rule.blocks.length > 0 && !e.demandTagsReviewed);
  });

/**
 * Pain lists are ranked from scratch, not filtered from the no-limit list: a pain report blocks the
 * painful exercise's whole similarity group at runtime, so its close variants are never offered.
 */
const ranked = (sc: SwapCtx) => sc.codes.length === 0 || sc.codes[0] === 'pain_injury';

/**
 * Plausible replacements: shared pattern or main muscle, or a hand-reviewed edge, minus what the
 * profile blocks, what can never fill one of its roles, and (for pain) its own similarity group.
 */
function candidates(from: Exercise, sc: SwapCtx): Exercise[] {
  const edges = new Set(from.substitutions.map((s) => s.to));
  const score = (e: Exercise) =>
    (edges.has(e.id) ? 4 : 0) + 3 * e.primaryTargets.filter((t) => from.primaryTargets.includes(t)).length + 2 * e.patterns.filter((x) => from.patterns.includes(x)).length + e.secondaryTargets.filter((t) => from.primaryTargets.includes(t)).length;
  return approved
    .filter((e) => e.id !== from.id && !outOf(e, sc.setting, sc.codes))
    .filter((e) => from.roles.some((r) => fitsRole(e, r)))
    .filter((e) => !(sc.codes[0] === 'pain_injury' && e.similarityGroup === from.similarityGroup))
    .map((e) => ({ e, s: score(e) }))
    .filter((x) => x.s >= 2)
    .sort((a, b) => b.s - a.s || a.e.id.localeCompare(b.e.id))
    .slice(0, 60)
    .map((x) => x.e);
}

async function buildSwap(store: Store<SwapEntry>, sc: SwapCtx, from: Exercise) {
  const pool = candidates(from, sc);
  const key = `${sc.key}#${from.id}`;
  const ask0 = { setting: sc.setting, codes: sc.codes };
  if (pool.length === 0) {
    store.entries[key] = { choices: [], proposed: [], issues: ['no candidates'], candidates: 0, model: 'none' };
    return;
  }
  const fromData = { ...compact(from), reviewedSubstitutes: from.substitutions };
  const cands = pool.map(compact);
  const known = (id: string) => pool.some((e) => e.id === id);
  for (let tries = 1; tries <= 3; tries++) {
    const rank = await ask<{ choices: SwapChoice[] }>({ task: 'swap_rank', ...ask0, from: fromData, candidates: cands });
    const proposed = rank.output.choices;
    let final: SwapChoice[] = [];
    let issues: string[] = [];
    if (proposed.length > 0) {
      const rev = await ask<{ result: { choices: SwapChoice[] }; issues: string[] }>({ task: 'swap_review', ...ask0, from: fromData, candidates: cands, proposal: proposed });
      final = rev.output.result.choices.filter((c) => proposed.some((x) => x.id === c.id)); // the reviewer may only remove or reorder
      issues = rev.output.issues;
    }
    const problems = checkSwapChoices(from.id, final, known);
    if (problems.length === 0) {
      store.entries[key] = { choices: final, proposed, issues, candidates: pool.length, model: rank.model };
      store.meta.model = rank.model; store.meta.promptVersion = rank.promptVersion; store.meta.guidanceVersion = rank.guidanceVersion;
      return;
    }
    console.warn(`  ${key}: check failed (${problems.join('; ')}), retry ${tries}`);
  }
  throw new Error(`${key}: no valid answer after 3 tries`);
}

// ---- Limit lists: adapt the reviewed no-limit list, several exercises per call ---------

async function buildLimitBatch(store: Store<SwapEntry>, sc: SwapCtx, froms: Exercise[]) {
  const items = froms.map((from) => {
    const base = (store.entries[`${sc.setting}/none#${from.id}`]?.choices ?? []).filter((c) => byId.has(c.id) && !outOf(byId.get(c.id)!, sc.setting, sc.codes));
    return { from, base };
  });
  const asked = items.filter((i) => i.base.length > 0);
  for (const i of items.filter((x) => x.base.length === 0)) store.entries[`${sc.key}#${i.from.id}`] = { choices: [], proposed: [], issues: ['no sound option under this limit'], candidates: 0, model: 'none' };
  if (!asked.length) return;
  const a = await ask<{ lists: { from: string; choices: SwapChoice[] }[]; issues: string[] }>({
    task: 'swap_limit_batch',
    effort: 'medium',
    setting: sc.setting,
    code: sc.codes[0],
    items: asked.map((i) => ({ from: compact(i.from), choices: i.base.map((c) => ({ ...c, exercise: { ...compact(byId.get(c.id)!), description: undefined } })) })),
  });
  for (const i of asked) {
    const got = a.output.lists.find((l) => l.from === i.from.id);
    const final = (got?.choices ?? []).filter((c) => i.base.some((b) => b.id === c.id));
    const ok = got && checkSwapChoices(i.from.id, final, (id) => byId.has(id)).length === 0;
    store.entries[`${sc.key}#${i.from.id}`] = ok
      ? { choices: final, proposed: i.base, issues: a.output.issues, candidates: i.base.length, model: a.model }
      : { choices: i.base, proposed: i.base, issues: ['kept the reviewed no-limit order'], candidates: i.base.length, model: a.model };
  }
}

// ---- Progression ----------------------------------------------------------------------

async function buildProgression(store: Store<ProgEntry>, sc: (typeof PROGRESSION_SCENARIOS)[number]) {
  const base = { loadType: sc.loadType, situation: sc.situation, experience: sc.experience, role: sc.role, caution: sc.caution };
  for (let tries = 1; tries <= 3; tries++) {
    const first = await ask<ProgressionDecision>({ task: 'progression', ...base });
    const rev = await ask<{ result: ProgressionDecision; issues: string[] }>({ task: 'progression_review', ...base, proposal: first.output });
    const d = rev.output.result;
    const problems = checkProgressionDecision(sc.loadType, d);
    if (problems.length === 0) {
      store.entries[sc.key] = { decision: d, proposed: first.output, issues: rev.output.issues, model: first.model };
      store.meta.model = first.model; store.meta.promptVersion = first.promptVersion; store.meta.guidanceVersion = first.guidanceVersion;
      return;
    }
    console.warn(`  ${sc.key}: check failed (${problems.join('; ')}), retry ${tries}`);
  }
  throw new Error(`${sc.key}: no valid answer after 3 tries`);
}

// ---- Audit: a fresh, independent reviewer re-checks every saved answer -------------

async function auditSwap(store: Store<SwapEntry>, key: string) {
  const e = store.entries[key]!;
  const [ctxKey, fromId] = key.split('#') as [string, string];
  const sc = SWAP_CONTEXTS.find((x) => x.key === ctxKey)!;
  const from = byId.get(fromId)!;
  if (e.choices.length === 0) { e.audit = []; return; }
  const pool = candidates(from, sc);
  const rev = await ask<{ result: { choices: SwapChoice[] }; issues: string[] }>({ task: 'swap_review', setting: sc.setting, codes: sc.codes, from: { ...compact(from), reviewedSubstitutes: from.substitutions }, candidates: pool.map(compact), proposal: e.choices });
  const final = rev.output.result.choices.filter((c) => e.choices.some((x) => x.id === c.id));
  if (checkSwapChoices(from.id, final, (id) => pool.some((x) => x.id === id)).length === 0) e.choices = final;
  e.audit = rev.output.issues;
}

async function auditProgression(store: Store<ProgEntry>, sc: (typeof PROGRESSION_SCENARIOS)[number]) {
  const e = store.entries[sc.key]!;
  const rev = await ask<{ result: ProgressionDecision; issues: string[] }>({ task: 'progression_review', loadType: sc.loadType, situation: sc.situation, experience: sc.experience, role: sc.role, caution: sc.caution, proposal: e.decision });
  if (checkProgressionDecision(sc.loadType, rev.output.result).length === 0) e.decision = rev.output.result;
  e.audit = rev.output.issues;
}

// ---- Runner ---------------------------------------------------------------------------

async function pool<T>(items: T[], work: (t: T) => Promise<void>, label: (t: T) => string, flush: () => void) {
  let next = 0;
  let done = 0;
  const failed: string[] = [];
  const started = Date.now();
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (next < items.length) {
        const item = items[next++]!;
        try {
          await work(item);
        } catch (e) {
          failed.push(`${label(item)}: ${String(e).slice(0, 160)}`);
        }
        done++;
        flush();
        if (done % 10 === 0 || done === items.length) console.log(`  ${done}/${items.length}  calls ${calls}  $${spent().toFixed(2)}  tokens in ${tokensIn} out ${tokensOut}  ${Math.round((Date.now() - started) / 60000)} min`);
      }
    }),
  );
  if (failed.length) console.warn(`  failed ${failed.length}:\n   ${failed.join('\n   ')}`);
}

function generate() {
  const swaps = load<SwapEntry>('swaps.json');
  const prog = load<ProgEntry>('progression.json');
  const pack: DecisionPack = {
    version: `${catalog.release}+${swaps.meta.promptVersion ?? prog.meta.promptVersion}+${(swaps.meta.updatedAt > prog.meta.updatedAt ? swaps.meta.updatedAt : prog.meta.updatedAt).slice(0, 10)}`,
    catalogRelease: catalog.release,
    guidanceVersion: swaps.meta.guidanceVersion ?? prog.meta.guidanceVersion,
    model: swaps.meta.model ?? prog.meta.model,
    swaps: {},
    progression: {},
  };
  for (const [key, e] of Object.entries(swaps.entries)) {
    const [ctx, from] = key.split('#') as [string, string];
    (pack.swaps[ctx] ??= {})[from] = e.choices.map(({ id, fit, why, evidence }) => ({ id, fit, why, evidence }));
  }
  for (const [key, e] of Object.entries(prog.entries)) {
    const { action, amount, note, evidence } = e.decision;
    pack.progression[key] = { action, amount, note, evidence };
  }
  const issues = checkPack(pack, (id) => byId.has(id));
  if (issues.length) throw new Error(`pack check failed:\n${issues.slice(0, 20).join('\n')}`);
  const file = resolve(root, 'packages/planning/src/decisions.generated.ts');
  writeFileSync(
    file,
    `// Generated by tools/catalog/src/decisions-build.ts (D-36). Do not edit by hand: rebuild the pack.\nimport type { DecisionPack } from './decisions.js';\n\nexport const PACK: DecisionPack = ${JSON.stringify(pack)};\n`,
  );
  console.log(`generated pack ${pack.version}: ${Object.values(pack.swaps).reduce((n, m) => n + Object.keys(m ?? {}).length, 0)} swap lists, ${Object.keys(pack.progression).length} progression decisions`);
}

// ---- Offline work files (no API): decisions written in a Claude Code session ---------
// `prep` writes batches of inputs; a session writes answers next to them and an independent
// reviewer checks them; `ingest` applies the same checks as the API path and saves them.

const guidanceDoc = () => ({ version: GUIDANCE_VERSION, rules: TRAINING_GUIDANCE.map((g) => ({ id: g.id, rule: g.rule, cite: g.cite })) });

function prep(dir: string) {
  mkdirSync(dir, { recursive: true });
  const store = load<SwapEntry>('swaps.json');
  const files: string[] = [];
  for (const sc of SWAP_CONTEXTS) {
    if (ranked(sc)) {
      const froms = approved.filter((e) => !outOf(e, sc.setting, sc.codes) && !store.entries[`${sc.key}#${e.id}`]).sort((a, b) => a.patterns[0]!.localeCompare(b.patterns[0]!) || a.id.localeCompare(b.id));
      for (let i = 0; i < froms.length; i += 10) {
        const part = froms.slice(i, i + 10);
        const items = part.map((f) => ({ from: { ...compact(f), reviewedSubstitutes: f.substitutions }, candidateIds: candidates(f, sc).map((e) => e.id) }));
        const ids = [...new Set(items.flatMap((x) => x.candidateIds))];
        const f = `${dir}/${sc.setting}-${sc.codes[0] ?? 'none'}-${String(i / 10).padStart(2, '0')}.json`;
        writeFileSync(f, JSON.stringify({ kind: 'rank', context: sc.key, trainingPlace: sc.setting, restrictions: [...sc.codes], items, exercises: Object.fromEntries(ids.map((id) => [id, compact(byId.get(id)!)])), trainingGuidance: guidanceDoc() }, null, 1));
        files.push(f);
      }
    } else {
      const froms = approved.filter((e) => !outOf(e, sc.setting, sc.codes) && store.entries[`${sc.setting}/none#${e.id}`] && !store.entries[`${sc.key}#${e.id}`]).sort((a, b) => a.patterns[0]!.localeCompare(b.patterns[0]!) || a.id.localeCompare(b.id));
      for (let i = 0; i < froms.length; i += 30) {
        const items = froms.slice(i, i + 30).map((f) => ({
          from: compact(f),
          base: (store.entries[`${sc.setting}/none#${f.id}`]!.choices).filter((c) => byId.has(c.id) && !outOf(byId.get(c.id)!, sc.setting, sc.codes)).map((c) => ({ ...c, exercise: { ...compact(byId.get(c.id)!), description: undefined } })),
        }));
        const f = `${dir}/${sc.setting}-${sc.codes[0]}-${String(i / 30).padStart(2, '0')}.json`;
        writeFileSync(f, JSON.stringify({ kind: 'limit', context: sc.key, trainingPlace: sc.setting, restriction: sc.codes[0], items, trainingGuidance: guidanceDoc() }, null, 1));
        files.push(f);
      }
    }
  }
  console.log(`prepared ${files.length} files:\n${files.join('\n')}`);
}

/** answers: { lists: [{ from, choices }] , issues?: string[] } for the input file `input`. */
function ingest(input: string, answers: string, proposedFile?: string, dry = false) {
  const inp = JSON.parse(readFileSync(input, 'utf8')) as { kind: 'rank' | 'limit'; context: string; items: { from: { id: string }; candidateIds?: string[]; base?: SwapChoice[] }[] };
  const ans = JSON.parse(readFileSync(answers, 'utf8')) as { lists: { from: string; choices: SwapChoice[] }[]; issues?: string[] };
  const prop = proposedFile ? (JSON.parse(readFileSync(proposedFile, 'utf8')) as { lists: { from: string; choices: SwapChoice[] }[] }) : null;
  const store = load<SwapEntry>('swaps.json');
  const problems: string[] = [];
  let saved = 0;
  for (const it of inp.items) {
    const allowed = new Set(inp.kind === 'rank' ? it.candidateIds : it.base!.map((b) => b.id));
    const got = ans.lists.find((l) => l.from === it.from.id);
    if (!got) { problems.push(`${it.from.id}: no answer`); continue; }
    const choices = got.choices.map(({ id, fit, why, evidence }) => ({ id, fit, why, evidence }));
    const bad = [...choices.filter((c) => !allowed.has(c.id)).map((c) => `${it.from.id}: ${c.id} not allowed here`), ...checkSwapChoices(it.from.id, choices, (id) => byId.has(id))];
    if (bad.length) { problems.push(...bad); continue; }
    store.entries[`${inp.context}#${it.from.id}`] = { choices, proposed: prop?.lists.find((l) => l.from === it.from.id)?.choices ?? (it.base ?? []), issues: ans.issues ?? [], candidates: allowed.size, model: 'claude-code-session' };
    saved++;
  }
  if (!dry) save('swaps.json', store);
  console.log(`${input}: ${dry ? 'valid' : 'saved'} ${saved}/${inp.items.length}${problems.length ? `\n  problems:\n   ${problems.join('\n   ')}` : ''}`);
  if (problems.length) process.exitCode = 1;
}

/**
 * After a release adds exercises: drop the saved lists those exercises could now appear in (they are
 * in the list's candidate pool) and the limit lists made from a dropped no-limit list, so `prep` or
 * `swaps`/`limits` rebuild exactly those. Lists for the new exercises themselves are missing already.
 */
function refresh(ids: string[]) {
  const store = load<SwapEntry>('swaps.json');
  const fresh = new Set(ids);
  for (const id of ids) if (!byId.has(id)) throw new Error(`${id} is not in ${catalog.release}`);
  const dropped: string[] = [];
  for (const sc of SWAP_CONTEXTS.filter(ranked)) {
    for (const e of approved) {
      const key = `${sc.key}#${e.id}`;
      if (store.entries[key] && candidates(e, sc).some((c) => fresh.has(c.id))) { delete store.entries[key]; dropped.push(key); }
    }
  }
  for (const key of Object.keys(store.entries)) {
    const [ctx, id] = key.split('#') as [string, string];
    const setting = ctx.split('/')[0];
    const sc = SWAP_CONTEXTS.find((x) => x.key === ctx);
    if (sc && !ranked(sc) && dropped.includes(`${setting}/none#${id}`)) { delete store.entries[key]; dropped.push(key); }
  }
  store.meta.catalogRelease = catalog.release;
  save('swaps.json', store);
  console.log(`refresh: dropped ${dropped.length} lists\n${dropped.join('\n')}`);
}

async function main() {
  if (mode === 'generate') return generate();
  if (mode === 'refresh') return refresh((sopt('ids') ?? '').split(',').filter(Boolean));
  if (mode === 'prep') return prep(sopt('dir') ?? resolve(root, '.decisions-work'));
  if (mode === 'ingest') return ingest(sopt('input')!, sopt('answers')!, sopt('proposed'));
  if (mode === 'check') return ingest(sopt('input')!, sopt('answers')!, undefined, true);
  await signIn();
  try {
    if (mode === 'audit') {
      const prog = load<ProgEntry>('progression.json');
      const pTodo = PROGRESSION_SCENARIOS.filter((sc) => prog.entries[sc.key] && !prog.entries[sc.key]!.audit).slice(0, LIMIT);
      console.log(`audit progression: ${pTodo.length}`);
      await pool(pTodo, (sc) => auditProgression(prog, sc), (sc) => sc.key, () => save('progression.json', prog));
      const sw = load<SwapEntry>('swaps.json');
      const sTodo = Object.keys(sw.entries).filter((k) => !sw.entries[k]!.audit).slice(0, LIMIT);
      console.log(`audit swaps: ${sTodo.length}`);
      await pool(sTodo, (k) => auditSwap(sw, k), (k) => k, () => save('swaps.json', sw));
      return;
    }
    if (mode === 'all' || mode === 'progression') {
      const store = load<ProgEntry>('progression.json');
      const todo = PROGRESSION_SCENARIOS.filter((sc) => !store.entries[sc.key]).slice(0, LIMIT);
      console.log(`progression: ${todo.length} to build (${Object.keys(store.entries).length} saved)`);
      await pool(todo, (sc) => buildProgression(store, sc), (sc) => sc.key, () => save('progression.json', store));
    }
    if (mode === 'all' || mode === 'swaps') {
      const store = load<SwapEntry>('swaps.json');
      // Every exercise someone could have in a plan for that place, with no limit.
      const todo = SWAP_CONTEXTS.filter(ranked).flatMap((sc) => approved.filter((e) => !outOf(e, sc.setting, sc.codes)).map((e) => ({ sc, e }))).filter(({ sc, e }) => !store.entries[`${sc.key}#${e.id}`]).slice(0, LIMIT);
      console.log(`swaps: ${todo.length} to build (${Object.keys(store.entries).length} saved)`);
      await pool(todo, ({ sc, e }) => buildSwap(store, sc, e), ({ sc, e }) => `${sc.key}#${e.id}`, () => save('swaps.json', store));
    }
    if (mode === 'all' || mode === 'limits') {
      const store = load<SwapEntry>('swaps.json');
      const batches: { sc: SwapCtx; froms: Exercise[] }[] = [];
      for (const sc of SWAP_CONTEXTS.filter((x) => !ranked(x))) {
        const froms = approved
          .filter((e) => !outOf(e, sc.setting, sc.codes) && store.entries[`${sc.setting}/none#${e.id}`] && !store.entries[`${sc.key}#${e.id}`])
          .sort((a, b) => a.patterns[0]!.localeCompare(b.patterns[0]!) || a.id.localeCompare(b.id));
        for (let i = 0; i < froms.length; i += 8) batches.push({ sc, froms: froms.slice(i, i + 8) });
      }
      console.log(`limits: ${batches.length} batches`);
      await pool(batches.slice(0, LIMIT), (b) => buildLimitBatch(store, b.sc, b.froms), (b) => `${b.sc.key}:${b.froms[0]!.id}`, () => save('swaps.json', store));
    }
  } finally {
    await signOut();
    console.log(`done: ${calls} calls, ${tokensIn} input tokens, ${tokensOut} output tokens, about $${spent().toFixed(2)}`);
  }
}

await main();
