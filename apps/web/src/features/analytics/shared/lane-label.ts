import type { AnalyticsLaneRow } from "../analytics.types";

type LaneEnd = AnalyticsLaneRow["origin"];

/** "Ontario, CA", or the city alone when the region is unknown. */
export function laneEndLabel({ city, region }: LaneEnd) {
  return region ? `${city}, ${region}` : city;
}

/** "Ontario, CA → Phoenix, AZ". */
export function laneLabel(
  lane: Pick<AnalyticsLaneRow, "origin" | "destination">
) {
  return `${laneEndLabel(lane.origin)} → ${laneEndLabel(lane.destination)}`;
}
