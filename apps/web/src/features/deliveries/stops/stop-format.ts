type StopAddress = {
  city: string | null;
  country: string | null;
  postalCode: string | null;
  region: string | null;
  street: string | null;
};

/**
 * Builds address lines and a single-line label, omitting empty fields.
 * Stop cards and compact labels share this assembly so partial addresses never
 * leave dangling separators or inconsistent ordering across the two views.
 * @example
 * // Before: { street: "1 Main St", city: "Austin", region: "TX", postalCode: "78701", country: "US" }
 * // After: { lines: ["1 Main St", "Austin, TX 78701, US"], full: "1 Main St, Austin, TX 78701, US" }
 */
export function formatStopAddress(stop: StopAddress) {
  const region = [stop.region, stop.postalCode].filter(Boolean).join(" ");

  const locality = [stop.city, region].filter(Boolean).join(", ");

  const lines = [
    stop.street,
    [locality, stop.country].filter(Boolean).join(", "),
  ]
    .filter((line): line is string => Boolean(line))
    .map((line) => line.trim())
    .filter(Boolean);

  return { full: lines.join(", "), lines };
}

/**
 * Stops in visit order with their display number, so a stop renamed or moved by
 * another client still renders in the position it now occupies.
 * Display numbers reflect visit order rather than assuming stored positions are
 * contiguous. Sorting a copy preserves the delivery array held in the query cache.
 * @example
 * // Before: [{ id: "b", position: 2 }, { id: "a", position: 0 }]
 * // After: [{ number: 1, stop: { id: "a", position: 0 } }, { number: 2, stop: { id: "b", position: 2 } }]
 */
export function sortAndNumberStopsByPosition<
  TStop extends { position: number },
>(stops: readonly TStop[]) {
  return stops
    .toSorted((a, b) => a.position - b.position)
    .map((stop, index) => ({ number: index + 1, stop }));
}

/**
 * Uses the location name, falling back to a human-readable stop number.
 * Shared by row labels, editor titles, and confirmations so the same stop remains
 * recognizable when its name is blank. Callers can supply its current display
 * number when stored positions do not match consecutive numbering.
 * @example
 * // Before: { locationName: " Warehouse ", position: 0 } -> After: "Warehouse"
 * // Before: { locationName: null, position: 1 } -> After: "Stop 2"
 */
export function getStopDisplayName(
  stop: {
    locationName: string | null;
    position: number;
  },
  number?: number
) {
  return stop.locationName?.trim() || `Stop ${number ?? stop.position + 1}`;
}

type StopMilestones = {
  arrivedAt: string | null;
  departedAt: string | null;
};

/** Match delivery completion: every current stop needs a departure. */
export function isStopComplete(stop: StopMilestones) {
  return stop.departedAt !== null;
}
