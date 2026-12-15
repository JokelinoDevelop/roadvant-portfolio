/** Whole-number percent change, or null when there is nothing to compare with. */
export function percentChange(current: number, previous: number | null) {
  if (previous === null || previous === 0) {
    return null;
  }

  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

/** The difference between two rates in whole points, or null when either is unmeasured. */
export function pointChange(current: number | null, previous: number | null) {
  if (current === null || previous === null) {
    return null;
  }

  return Math.round(current - previous);
}

/** Days in an inclusive calendar range, read as UTC dates. */
export function rangeDays(from: string, to: string) {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);

  return Math.round(ms / 86_400_000) + 1;
}
