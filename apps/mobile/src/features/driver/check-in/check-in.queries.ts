import { ApiError, DriverCheckIns } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

import { driverKeys } from "../driver.keys";

/** A check-in on the open delivery screen shows within a minute, push or not. */
const CHECK_IN_REFRESH_MS = 60_000;

export const checkInQueries = {
  /** The check-in waiting for the driver's reply on the assignment; null when none is. */
  open: (userId: string, requestId: string) =>
    queryOptions({
      queryKey: driverKeys.checkIn(userId, requestId),
      queryFn: async ({ signal }) => {
        const { data } = await DriverCheckIns.findOpen({
          path: { requestId },
          signal,
          throwOnError: true,
        });

        return data.checkIn;
      },
      staleTime: 30_000,
      refetchInterval: CHECK_IN_REFRESH_MS,
      retry: (failureCount: number, error: Error) =>
        !(
          error instanceof ApiError &&
          [400, 401, 403, 404, 422].includes(error.status)
        ) && failureCount < 2,
    }),
};
