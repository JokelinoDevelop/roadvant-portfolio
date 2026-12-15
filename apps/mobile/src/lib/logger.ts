/**
 * The driver app's log sink. Features report failures they deliberately
 * survive (a background sync, a best-effort cleanup) here instead of calling
 * `console` directly, so every log line leaves the app through one place.
 * Pass the caught error, never credentials or request payloads.
 */
export const logger = {
  error(message: string, error: unknown) {
    console.error(message, error);
  },
  warn(message: string, error: unknown) {
    console.warn(message, error);
  },
};
