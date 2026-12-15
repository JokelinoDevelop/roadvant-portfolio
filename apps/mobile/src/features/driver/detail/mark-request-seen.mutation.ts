import { DriverRequests } from "@roadvant/api-client";
import type { DriverRequestListResponseDtoOutput } from "@roadvant/api-client";
import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { driverKeys } from "../driver.keys";

type RequestListPages = InfiniteData<DriverRequestListResponseDtoOutput>;

/** Sets one request's unread flag in every cached list, leaving the rest as they are. */
function setUnseenInLists(
  client: QueryClient,
  userId: string,
  requestId: string,
  isUnseen: boolean
) {
  client.setQueriesData<RequestListPages>(
    { queryKey: driverKeys.lists(userId) },
    (lists) =>
      lists
        ? {
            ...lists,
            pages: lists.pages.map((page) => ({
              ...page,
              data: page.data.map((item) =>
                item.id === requestId ? { ...item, isUnseen } : item
              ),
            })),
          }
        : lists
  );
}

/** True when a cached list already shows this request as read. */
function isKnownSeen(client: QueryClient, userId: string, requestId: string) {
  return client
    .getQueriesData<RequestListPages>({ queryKey: driverKeys.lists(userId) })
    .some(([, lists]) =>
      lists?.pages.some((page) =>
        page.data.some((item) => item.id === requestId && !item.isUnseen)
      )
    );
}

/**
 * Tells the server the driver opened a request. The unread dot clears in every
 * cached list at once; if the server refuses, only that request's dot comes
 * back, so newer list data is never overwritten. Lists refresh afterwards, so
 * a read that raced the call cannot leave a stale dot. The endpoint is
 * idempotent, so opening the same request again is harmless.
 */
export function useMarkRequestSeen(userId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (requestId: string) => {
      const { data } = await DriverRequests.markSeen({
        path: { requestId },
        throwOnError: true,
      });

      return data;
    },
    onMutate: async (requestId) => {
      await client.cancelQueries({ queryKey: driverKeys.lists(userId) });
      setUnseenInLists(client, userId, requestId, false);
    },
    onError: (_error, requestId) => {
      setUnseenInLists(client, userId, requestId, true);
    },
    onSettled: () =>
      client.invalidateQueries({ queryKey: driverKeys.lists(userId) }),
  });
}

/**
 * Marks a pending request seen once its detail shows it is pending. Skipped
 * when a cached list already shows it read; opened from a link with nothing
 * cached, the call is made.
 */
export function useMarkSeenOnOpen(
  userId: string,
  requestId: string,
  isPendingRequest: boolean
) {
  const client = useQueryClient();
  const { mutate: markSeen } = useMarkRequestSeen(userId);

  useEffect(() => {
    if (
      isPendingRequest &&
      requestId &&
      !isKnownSeen(client, userId, requestId)
    ) {
      markSeen(requestId);
    }
  }, [client, isPendingRequest, markSeen, requestId, userId]);
}
