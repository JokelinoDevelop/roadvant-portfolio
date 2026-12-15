import { useQuery } from "@tanstack/react-query";

import type { PlannedStop } from "./create-delivery-form.options";
import { deliveryPlanningQueries } from "./delivery-planning.queries";

/**
 * The drive from the pickup to the drop-off in seconds, once both are placed
 * on the map; null until then or while it is being worked out.
 */
export function useDriveSeconds(
  organizationId: string,
  pickup: PlannedStop | undefined,
  dropoff: PlannedStop | undefined
) {
  const placed = [pickup, dropoff].flatMap((stop) =>
    !stop || stop.latitude === null || stop.longitude === null
      ? []
      : [{ latitude: stop.latitude, longitude: stop.longitude }]
  );

  const { data } = useQuery(
    deliveryPlanningQueries.routeEstimate(organizationId, placed)
  );

  return data?.legs[0]?.durationSeconds ?? null;
}
