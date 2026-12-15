export const PINO_LOG_LEVEL_ARRAY = [
  "debug",
  "info",
  "warn",
  "error",
  "silent",
  "fatal",
  "trace",
] as const;

/**
 * Request and response headers that carry credentials. Each request log line
 * would otherwise hold the caller's session cookie, enough to sign in as them.
 */
export const REDACTED_LOG_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
];
