/**
 * How often uploads may refresh a delivery's route, from how far out the
 * last stored route put the truck. Far from the stop the ETA barely moves,
 * so routing calls scale with the trucks near their stops, not with every
 * active truck. The cadence tightens to 2 minutes 45 minutes out, before the
 * 30-minute approach alert can be due, so that alert is at most one short
 * interval late. Beyond 2 hours it is 10 minutes, under the 15-minute location
 * quiet threshold, so the stored ETA never goes stale between refreshes.
 */
const MINUTE_MS = 60_000;

/** Without a stored route (no provider yet, or none found): today's cadence. */
export const UNKNOWN_ETA_REFRESH_MS = 3 * MINUTE_MS;

const BANDS = [
  { atLeastSeconds: 2 * 60 * 60, intervalMs: 10 * MINUTE_MS },
  { atLeastSeconds: 45 * 60, intervalMs: 5 * MINUTE_MS },
  { atLeastSeconds: 0, intervalMs: 2 * MINUTE_MS },
] as const;

export function etaRefreshIntervalMs(remainingDurationSeconds: number | null) {
  if (remainingDurationSeconds === null) {
    return UNKNOWN_ETA_REFRESH_MS;
  }

  const band = BANDS.find(
    ({ atLeastSeconds }) => remainingDurationSeconds >= atLeastSeconds
  );

  return band?.intervalMs ?? UNKNOWN_ETA_REFRESH_MS;
}
