import { ApiError } from "@roadvant/api-client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { driverKeys } from "../driver.keys";
import type { DriverDetailSource } from "../driver.keys";
import { driverQueries } from "../driver.queries";

export function useDriverDetail(
  userId: string,
  detailSource: DriverDetailSource,
  requestId: string,
  enabled: boolean
) {
  const client = useQueryClient();
  const options = driverQueries.detail(userId, detailSource, requestId);

  const query = useQuery({
    ...options,
    enabled: enabled && !!userId && !!requestId,
  });

  const isUnavailable =
    query.error instanceof ApiError && query.error.status === 404;

  useEffect(() => {
    if (isUnavailable) {
      client.removeQueries({
        queryKey: driverKeys.detail(userId, detailSource, requestId),
        exact: true,
      });
    }
  }, [client, isUnavailable, userId, detailSource, requestId]);

  return {
    ...query,
    data: isUnavailable ? undefined : query.data,
    isUnavailable,
  };
}
