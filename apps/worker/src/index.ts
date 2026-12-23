/** RepRhythm Worker: the /v1 API (app.ts) and the PWA's static assets on one origin. */
import { createApp } from './app.js';
import { runReminders } from './reminders.js';
import { pruneCounters } from './ratelimit.js';
import { pruneSessions } from './auth.js';
import { pruneOAuth } from './mcp/oauth.js';
import type { Env } from './env.js';
import { serveStatic } from './static.js';

const app = createApp();

// Everything else is the PWA, embedded in the Worker.
app.get('*', (c) => serveStatic(c.req.raw));

export { ProgramRunner } from './runner.js';
export default {
  fetch: app.fetch,
  /** Every 15 minutes: send due reminders (REM-02) and drop old rate-limit windows. */
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runReminders(env).then((r) => console.log(JSON.stringify({ job: 'reminders', ...r }))));
    ctx.waitUntil(pruneCounters(env.DB).catch((e) => console.error(JSON.stringify({ job: 'prune_counters', error: (e as Error).name }))));
    ctx.waitUntil(pruneOAuth(env.DB).catch((e) => console.error(JSON.stringify({ job: 'prune_oauth', error: (e as Error).name }))));
    ctx.waitUntil(pruneSessions(env.DB).catch((e) => console.error(JSON.stringify({ job: 'prune_sessions', error: (e as Error).name }))));
  },
} satisfies ExportedHandler<Env>;
