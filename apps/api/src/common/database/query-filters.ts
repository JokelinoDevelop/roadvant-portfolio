import { gte, ilike, lte } from "drizzle-orm";
import type { Column } from "drizzle-orm";

/**
 * Reusable `WHERE` fragments for the filters every list endpoint offers.
 *
 * Each returns `undefined` when its input is absent, so a repository composes a
 * filter set by handing the lot to Drizzle's `and(...)` — which drops the
 * `undefined`s and returns `undefined` itself when nothing is left:
 *
 * ```ts
 * const where = and(
 *   containsText(usersTable.name, search),
 *   atOrAfter(usersTable.createdAt, createdFrom)
 * );
 * ```
 */

/**
 * `%` and `_` are wildcards to `LIKE`, so a search for `50%` or `foo_bar` would
 * otherwise match far more than the user typed. Backslash is Postgres' default
 * escape character, and the pattern travels as a bound parameter, so escaping
 * here is about the pattern language — not about injection.
 */
function escapeLikePattern(value: string) {
  return value.replaceAll(/[\\%_]/gu, String.raw`\$&`);
}

/** Case-insensitive "contains" match. */
export function containsText(column: Column, search: string | undefined) {
  if (!search) {
    return;
  }

  return ilike(column, `%${escapeLikePattern(search)}%`);
}

/** Lower bound of a date range, from an ISO-8601 string. */
export function atOrAfter(column: Column, value: string | undefined) {
  if (!value) {
    return;
  }

  return gte(column, new Date(value));
}

/** Upper bound of a date range, from an ISO-8601 string. */
export function atOrBefore(column: Column, value: string | undefined) {
  if (!value) {
    return;
  }

  return lte(column, new Date(value));
}
