import { useInfiniteQuery } from "@tanstack/react-query";

import { driverQueries } from "../driver.queries";

/**
 * The assignment, when the driver can still read its chat although the
 * delivery is gone: the load was cancelled while they held it. Asked only
 * while `enabled`, which is when the delivery detail is unavailable, and
 * answered only by a read made now: a thread cached while the load was
 * active says nothing about whether it is still readable.
 */
export function useCancelledChat(
  userId: string,
  requestId: string,
  enabled: boolean
) {
  const thread = useInfiniteQuery({
    ...driverQueries.messages(userId, requestId),
    enabled: enabled && !!userId,
    refetchInterval: false,
  });

  return enabled && thread.isSuccess && thread.isFetchedAfterMount
    ? { requestId }
    : null;
}
