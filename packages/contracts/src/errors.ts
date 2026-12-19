export const ERROR_CODES = [
  'invalid_input',
  'invalid_auth',
  'forbidden',
  'not_found',
  'revision_conflict',
  'rate_limited',
  'quota_exhausted',
  'unsupported_scenario',
  'temporarily_unavailable',
  'internal',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ApiError {
  error: { code: ErrorCode; message: string; requestId: string; retryAfterSeconds?: number };
}
