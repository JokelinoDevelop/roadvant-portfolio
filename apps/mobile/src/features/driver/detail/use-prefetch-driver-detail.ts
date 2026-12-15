import { useQueryClient } from "@tanstack/react-query";

import { useSession } from "@/features/auth/hooks/use-session";

import type { DriverDetailSource } from "../driver.keys";
import { driverQueries } from "../driver.queries";

/**
 * Starts loading a request or delivery while the driver's finger is still on
 * the card, so the screen usually opens with its data already in the cache.
 * A failed prefetch is ignored here; the screen's own query reports it.
 */
export function usePrefetchDriverDetail(detailSource: DriverDetailSource) {
  const client = useQueryClient();
  const { data: session } = useSession();
  const userId = session?.user.id;

  return (requestId: string) => {
    if (!userId) {
      return;
    }

    void client.prefetchQuery(
      driverQueries.detail(userId, detailSource, requestId)
    );
  };
}
