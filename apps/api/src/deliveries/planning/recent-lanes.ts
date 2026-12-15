import type { RecentLane } from "./dto/recent-lanes.dto";
import {
  countDriverRuns,
  LANE_RATE_SAMPLE,
  summarizeLaneRates,
} from "./lane-rates";

/** How many lanes the builder offers to reuse. */
export const RECENT_LANE_LIMIT = 3;

type LaneEnd = {
  customerLocationId: string | null;
  locationName: string | null;
  city: string | null;
  region: string | null;
};

/** A booked load with its first and last stop, newest first. */
export type RecentLaneLoad = {
  deliveryId: string;
  createdAt: Date;
  rateCents: number | null;
  driverPayCents: number | null;
  rosterDriverId: string | null;
  rosterDriverName: string | null;
  pickup: LaneEnd;
  dropoff: LaneEnd;
};

/** One end by its saved location, else by its city and region. */
function endKey(end: LaneEnd) {
  return (
    end.customerLocationId ??
    `${(end.city ?? "").toLowerCase()}|${(end.region ?? "").toLowerCase()}`
  );
}

function median(values: readonly number[]) {
  return summarizeLaneRates(values)?.suggestedCents ?? null;
}

/**
 * The customer's lanes from their booked loads (newest first): how often and
 * when last each ran, the newest load to copy, the roster driver who ran it
 * most, and the median of its newest rates and driver pay. Most used first,
 * ties by the most recent. Rates are left out when `canReadRates` is false.
 */
export function groupRecentLanes(
  loads: readonly RecentLaneLoad[],
  canReadRates: boolean,
  limit = RECENT_LANE_LIMIT
): RecentLane[] {
  const lanes = new Map<string, RecentLaneLoad[]>();

  for (const load of loads) {
    const key = `${endKey(load.pickup)}→${endKey(load.dropoff)}`;
    lanes.set(key, [...(lanes.get(key) ?? []), load]);
  }

  return [...lanes.entries()]
    .flatMap(([, laneLoads]) => {
      const [latest] = laneLoads;

      if (!latest) {
        return [];
      }

      const [topRun] = countDriverRuns(
        laneLoads.map((load) => load.rosterDriverId)
      );

      const usualName = topRun
        ? laneLoads.find(
            (load) => load.rosterDriverId === topRun.rosterDriverId
          )?.rosterDriverName
        : null;

      const sample = (pick: (load: RecentLaneLoad) => number | null) =>
        laneLoads
          .flatMap((load) => {
            const value = pick(load);

            return value === null ? [] : [value];
          })
          .slice(0, LANE_RATE_SAMPLE);

      return [
        {
          pickup: latest.pickup,
          dropoff: latest.dropoff,
          loadCount: laneLoads.length,
          lastLoadAt: latest.createdAt,
          latestDeliveryId: latest.deliveryId,
          usualDriver:
            topRun && usualName
              ? {
                  rosterDriverId: topRun.rosterDriverId,
                  name: usualName,
                  runCount: topRun.loadCount,
                }
              : null,
          rateCents: canReadRates
            ? median(sample((load) => load.rateCents))
            : null,
          driverPayCents: canReadRates
            ? median(
                sample((load) =>
                  load.rosterDriverId === null ? null : load.driverPayCents
                )
              )
            : null,
        },
      ];
    })
    .toSorted(
      (a, b) =>
        b.loadCount - a.loadCount ||
        new Date(b.lastLoadAt).getTime() - new Date(a.lastLoadAt).getTime()
    )
    .slice(0, limit);
}
