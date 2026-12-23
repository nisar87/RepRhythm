/**
 * The /v1 API as a Hono app (no static assets, no Durable Object), so tests can
 * drive it directly. index.ts adds the PWA and the Worker entry points.
 *
 *   /v1/auth/enter            number sign-in (public, rate limited)
 *   /v1/admin/bootstrap       first admin (one-time code)
 *   /v1/admin/accounts/*      create / replace numbers (admin)
 *   /v1/me/*                  everything for the signed-in person (per-account rate limits)
 *   /v1/review/*              catalog review (reviewer/admin)
 *   /v1/dev/*                 staging-only tooling (DEV_TOOLS_KEY)
 *   /v1/admin/decisions/ask   build-time Claude decisions (admin, staging/test only; D-36)
 *   /.well-known/*, /oauth/*  sign-in for AI assistants (OAuth 2.1, D-45)
 *   /mcp                      the AI assistant connector (MCP, OAuth bearer)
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
import { devRoutes, reviewRoutes } from './routes/review.js';
import { decisionBuildRoutes } from './routes/decisions-build.js';
import { accountRateLimit } from './ratelimit.js';
import { aiRoutes } from './routes/ai.js';
import { oauthRoutes } from './mcp/oauth.js';
import { mcpRoutes } from './mcp/server.js';
import { ApiFailure, errorResponse, newId } from './util.js';

export function createApp(): Hono<AppEnv> {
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

  app.use('/v1/me/*', requireAccount, accountRateLimit);
  app.route('/v1/me', sessionRoutes);
  app.route('/v1/me', profileRoutes);
  app.route('/v1/me', workoutRoutes);
  app.route('/v1/me', nutritionRoutes);
  app.route('/v1/me', feedbackRoutes);
  app.route('/v1/me', reminderRoutes);
  app.route('/v1/me', bodyRoutes);
  app.route('/v1/me', aiRoutes);
  app.route('/v1/admin/feedback', adminFeedbackRoutes);

  app.route('/v1/review', reviewRoutes);
  app.route('/v1/dev', devRoutes);
  app.route('/v1/admin/decisions', decisionBuildRoutes);

  // AI assistant connector (D-45): OAuth discovery and sign-in, and the MCP endpoint.
  app.route('/', oauthRoutes);
  app.route('/', mcpRoutes);

  app.all('/v1/*', (c) => c.json({ error: { code: 'not_found', message: 'Not found', requestId: c.get('requestId') } }, 404));

  app.onError((err, c) => {
    if (err instanceof ApiFailure) return errorResponse(c, err);
    // Log the type and request id only; never bodies, numbers or tokens.
    // The message is left out: a future error could carry a value from the request.
    console.error(JSON.stringify({ requestId: c.get('requestId'), error: err.name }));
    return c.json({ error: { code: 'internal', message: 'Something went wrong. Please try again.', requestId: c.get('requestId') } }, 500);
  });
  return app;
}
