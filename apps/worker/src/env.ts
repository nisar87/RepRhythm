export interface Env {
  DB: D1Database;
  ENVIRONMENT: 'staging' | 'pilot' | 'test';
  /** HMAC key for account numbers. Secret. */
  ACCOUNT_PEPPER: string;
  /** One-time code that creates the first admin account. Secret; useless once an admin exists. */
  BOOTSTRAP_CODE?: string;
  /** Claude API key. Secret. Absent ⇒ template programs only. */
  ANTHROPIC_API_KEY?: string;
  CLAUDE_MODEL?: string;
  /** Staging only: allow unreviewed drafts in workouts (flagged in UI). */
  /** Staging only: key for the dev Claude proxy used by catalog tooling. */
  DEV_TOOLS_KEY?: string;
  /** Monthly per-account cap on paid program-generation calls (a repair turn counts as a call). Default 10. */
  GENERATION_CAP_PER_MONTH?: string;
  /** Monthly cap on paid program-generation calls across all accounts. Default 200. */
  GENERATION_CAP_GLOBAL?: string;
  /** Staging only: daily cap on calls through the dev Claude proxy. Default 30. */
  DEV_CLAUDE_DAILY_CAP?: string;
  /** Background Claude program generation (Durable Object). */
  PROGRAM_RUNNER: DurableObjectNamespace;
  /** VAPID signing key for Web Push, as a private JWK. Secret. Absent ⇒ reminders can't send. */
  VAPID_PRIVATE_JWK?: string;
  /** VAPID contact (an https URL; never a personal email). */
  VAPID_SUBJECT?: string;
}

export interface AuthedAccount {
  id: string;
  preferredName: string | null;
  role: 'user' | 'reviewer' | 'admin';
  onboardedAt: string | null;
}

export type AppEnv = { Bindings: Env; Variables: { account: AuthedAccount; requestId: string } };
