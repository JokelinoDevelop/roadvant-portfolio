/**
 * How many stops one delivery may have. Enforced by the API on every write that
 * can add one, and by the client so the limit is visible before a request is
 * attempted — both read this so the two cannot drift.
 */
export const MAX_STOPS_PER_DELIVERY = 100;
