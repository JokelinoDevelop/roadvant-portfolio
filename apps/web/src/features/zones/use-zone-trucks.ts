import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { deliveriesQueries } from "@/features/deliveries/deliveries.queries";

import type { Zone, ZoneTruck } from "./zones.types";

const NO_TRUCKS: ZoneTruck[] = [];
const NOBODY_INSIDE: Zone["trucksInside"] = [];

/** Every open load with a reporting truck, as the dispatch board shows them. */
const OPEN_LOADS = { search: "", status: "ongoing" } as const;

/**
 * Where the trucks inside a zone are. The zone lists them by load, without
 * positions, so their last positions come from the board's live positions;
 * nothing is fetched while the zone is empty.
 */
export function useZoneTrucks(
  organizationId: string,
  zone: Zone | undefined
): readonly ZoneTruck[] {
  const inside = zone?.trucksInside ?? NOBODY_INSIDE;

  const { data } = useQuery({
    ...deliveriesQueries.livePositions(organizationId, OPEN_LOADS),
    enabled: inside.length > 0,
  });

  return useMemo(() => {
    if (!data || inside.length === 0) {
      return NO_TRUCKS;
    }

    return inside.flatMap((truck) => {
      const position = data.data.find(
        (item) => item.deliveryId === truck.deliveryId
      );

      return position
        ? [
            {
              deliveryId: truck.deliveryId,
              label: truck.truckNumber
                ? `TRK ${truck.truckNumber}`
                : truck.loadNumber,
              latitude: position.latitude,
              longitude: position.longitude,
            },
          ]
        : [];
    });
  }, [data, inside]);
}
