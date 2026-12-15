import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import type { BoardRoute } from "../board/board-route";
import { deliveriesQueries } from "../deliveries.queries";
import type { DeliveryListItem } from "../deliveries.types";
import { deliveryTimeState } from "../shared/delivery-stage";

/**
 * The selected load's placed stops in order, coloured by its time state, for
 * the board map. The coordinates come from the load's detail, which the
 * selected load card already reads; stops not placed yet are left out.
 */
export function useSelectedRoute(
  organizationId: string,
  row: DeliveryListItem | undefined
): BoardRoute | null {
  const { data: delivery } = useQuery({
    ...deliveriesQueries.detail(organizationId, row?.id ?? ""),
    enabled: row !== undefined,
  });

  return useMemo(() => {
    if (!row || delivery?.id !== row.id) {
      return null;
    }

    const stops = delivery.stops.flatMap(
      ({ coordinates }): BoardRoute["stops"] =>
        coordinates ? [[coordinates.longitude, coordinates.latitude]] : []
    );

    return { deliveryId: row.id, stops, tone: deliveryTimeState(row) };
  }, [delivery, row]);
}
