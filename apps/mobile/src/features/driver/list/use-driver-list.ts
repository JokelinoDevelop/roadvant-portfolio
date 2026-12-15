import { ApiError } from "@roadvant/api-client";
import {
  isCancelledError,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type { DriverListPosition, DriverListView } from "../driver.keys";
import { driverQueries } from "../driver.queries";

export function useDriverList(
  userId: string,
  listView: DriverListView,
  enabled: boolean,
  position: DriverListPosition | null = null
) {
  const client = useQueryClient();
  const options = driverQueries.list(userId, listView, undefined, position);
  const query = useInfiniteQuery({ ...options, enabled: enabled && !!userId });

  // Offset boundaries may move between reads; display each request once.
  const items = [
    ...new Map(
      (query.data?.pages.flatMap((page) => page.data) ?? []).map((item) => [
        item.id,
        item,
      ])
    ).values(),
  ];

  async function refresh() {
    if (
      !enabled ||
      !userId ||
      client.isFetching({ queryKey: options.queryKey })
    ) {
      return;
    }

    try {
      // Fetch one fresh page atomically. Query retains every old page on failure;
      // success replaces them together, without exposing stale later pages.
      await client.fetchInfiniteQuery({ ...options, pages: 1, staleTime: 0 });
    } catch (error) {
      if (!(error instanceof ApiError) && !isCancelledError(error)) {
        throw error;
      }
      // Query exposes request errors alongside the retained rows. Session
      // teardown may cancel this fetch after its screen has departed.
    }
  }

  return {
    total: query.data?.pages[0]?.meta.total,
    items,
    error: query.error,
    isLoading: query.isPending,
    isFetching: query.isFetching,
    isRefreshing: query.isRefetching && !query.isFetchingNextPage,
    hasMore: query.hasNextPage,
    loadMore: () => {
      if (
        enabled &&
        userId &&
        query.hasNextPage &&
        !client.isFetching({ queryKey: options.queryKey })
      ) {
        void query.fetchNextPage({ cancelRefetch: false });
      }
    },
    refresh,
  };
}
