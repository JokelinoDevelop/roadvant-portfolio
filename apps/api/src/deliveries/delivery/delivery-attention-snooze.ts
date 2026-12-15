/** A load can be set aside for at most a week: longer hides a problem. */
export const MAX_SNOOZE_MS = 7 * 24 * 60 * 60_000;

/** Whether `until` is a time a snooze may run to: later than now, within a week. */
export function isValidSnoozeUntil(until: Date, now: number) {
  const time = until.getTime();

  return time > now && time <= now + MAX_SNOOZE_MS;
}
