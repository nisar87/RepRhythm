/**
 * RepRhythm Worker: the /v1 API and the PWA's static assets on one origin.
 *
 *   /v1/auth/enter            number sign-in (public, rate limited)
 *   /v1/admin/bootstrap       first admin (one-time code)
 *   /v1/admin/accounts/*      create / replace numbers (admin)
 *   /v1/me/*                  everything for the signed-in person
 *   /v1/review/*              catalog review (reviewer/admin)
 *   /v1/dev/*                 staging-only tooling (DEV_TOOLS_KEY)
 */
import { Hono } from 'hono';
import type { AppEnv } from './env.js';
import { adminAccountRoutes, authRoutes, bootstrapRoute, requireAccount, sessionRoutes } from './auth.js';
import { profileRoutes } from './routes/profile.js';
import { workoutRoutes } from './routes/workouts.js';
import { nutritionRoutes } from './routes/nutrition.js';
import { adminFeedbackRoutes, feedbackRoutes } from './routes/feedback.js';
import { reminderRoutes } from './routes/reminders.js';
import { bodyRoutes } from './routes/body.js';
import { runReminders } from './reminders.js';
import type { Env } from './env.js';
import { devRoutes, reviewRoutes } from './routes/review.js';
import { ApiFailure, errorResponse, newId } from './util.js';
import { serveStatic } from './static.js';

const app = new Hono<AppEnv>();

app.use('/v1/*', async (c, next) => {
  c.set('requestId', c.req.header('cf-ray') ?? newId('req_'));
  await next();
  c.header('cache-control', 'no-store');
  c.header('x-content-type-options', 'nosniff');
});

app.get('/v1/health', (c) => c.json({ ok: true, environment: c.env.ENVIRONMENT }));
app.route('/v1/auth', authRoutes);
app.route('/v1/admin/bootstrap', bootstrapRoute);
app.route('/v1/admin/accounts', adminAccountRoutes);

app.use('/v1/me/*', requireAccount);
app.route('/v1/me', sessionRoutes);
app.route('/v1/me', profileRoutes);
app.route('/v1/me', workoutRoutes);
app.route('/v1/me', nutritionRoutes);
app.route('/v1/me', feedbackRoutes);
app.route('/v1/me', reminderRoutes);
app.route('/v1/me', bodyRoutes);
app.route('/v1/admin/feedback', adminFeedbackRoutes);

app.route('/v1/review', reviewRoutes);
app.route('/v1/dev', devRoutes);

app.all('/v1/*', (c) => c.json({ error: { code: 'not_found', message: 'Not found', requestId: c.get('requestId') } }, 404));

app.onError((err, c) => {
  if (err instanceof ApiFailure) return errorResponse(c, err);
  // Log the type and request id only; never bodies, numbers or tokens.
  console.error(JSON.stringify({ requestId: c.get('requestId'), error: err.name, message: err.message.slice(0, 200) }));
  return c.json({ error: { code: 'internal', message: 'Something went wrong. Please try again.', requestId: c.get('requestId') } }, 500);
});

// Everything else is the PWA, embedded in the Worker.
app.get('*', (c) => serveStatic(c.req.raw));

export { ProgramRunner } from './runner.js';
export default {
  fetch: app.fetch,
  /** Every 15 minutes: send due reminders (REM-02). */
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runReminders(env).then((r) => console.log(JSON.stringify({ job: 'reminders', ...r }))));
  },
} satisfies ExportedHandler<Env>;
