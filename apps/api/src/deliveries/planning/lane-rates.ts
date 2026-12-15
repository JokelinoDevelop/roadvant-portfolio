/** How many of the lane's newest rated loads the rate hint reads. */
export const LANE_RATE_SAMPLE = 5;

export type LaneRates = {
  lowCents: number;
  highCents: number;
  suggestedCents: number;
};

/**
 * The range and median of a lane's recent rates, the median rounded to
 * whole dollars as brokers quote. Null without any rate.
 */
export function summarizeLaneRates(
  rateCents: readonly number[]
): LaneRates | null {
  if (rateCents.length === 0) {
    return null;
  }

  const sorted = rateCents.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);

  const median =
    sorted.length % 2 === 1
      ? (sorted[middle] ?? 0)
      : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;

  return {
    lowCents: sorted[0] ?? 0,
    highCents: sorted.at(-1) ?? 0,
    suggestedCents: Math.round(median / 100) * 100,
  };
}

/** Loads per roster driver, most first (ties by id, so the order is stable). */
export function countDriverRuns(
  rosterDriverIds: readonly (string | null)[]
): { rosterDriverId: string; loadCount: number }[] {
  const counts = new Map<string, number>();

  for (const id of rosterDriverIds) {
    if (id !== null) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }

  return [...counts.entries()]
    .map(([rosterDriverId, loadCount]) => ({ rosterDriverId, loadCount }))
    .toSorted(
      (a, b) =>
        b.loadCount - a.loadCount ||
        a.rosterDriverId.localeCompare(b.rosterDriverId)
    );
}
