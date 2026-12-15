export const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns the instant `days` days before `from` (defaults to now).
 * Example: `daysAgo(2, new Date("2026-01-03T00:00:00Z"))` returns Jan 1 at 00:00 UTC.
 */
export function daysAgo(days: number, from: Date = new Date()): Date {
  return new Date(from.getTime() - days * DAY_MS);
}

/**
 * Compares nullable dates by instant rather than object identity.
 * Example: `sameInstant(new Date(0), new Date(0))` returns `true`.
 */
export function sameInstant(first: Date | null, second: Date | null): boolean {
  return (first?.getTime() ?? null) === (second?.getTime() ?? null);
}

/**
 * Returns a date offset by `hours` from `from`; negative values go backward.
 * Example: `offsetByHours(new Date("2026-01-01T12:00:00Z"), -2)` returns 10:00 UTC.
 */
export function offsetByHours(from: Date, hours: number): Date {
  return new Date(from.getTime() + hours * 60 * 60 * 1000);
}
