import { useIsMutating } from "@tanstack/react-query";

import { deliveriesKeys } from "../deliveries.queries";
import type { DeliveryDetail } from "../deliveries.types";

/**
 * Completing or cancelling waits while the delivery refreshes, while another
 * write to it is pending (a details save started on an earlier visit counts),
 * or while the page holds a copy it could not refresh.
 */
export function useLifecycleBlocked(
  delivery: DeliveryDetail,
  isFetching: boolean,
  needsFreshDetail: boolean
) {
  const pendingWrites = useIsMutating({
    mutationKey: deliveriesKeys.detail(delivery.organizationId, delivery.id),
  });

  return isFetching || pendingWrites > 0 || needsFreshDetail;
}
