import { BrokerProof } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

import { deliveriesKeys } from "../deliveries.queries";

/**
 * File links are presigned for 15 minutes. Refetching well inside that keeps
 * every thumbnail and lightbox link valid while the page stays open; a hidden
 * tab pauses the interval and refetches on focus because the data is stale.
 */
const STALE_MS = 5 * 60 * 1000;

const REFRESH_MS = 10 * 60 * 1000;

export const proofKeys = {
  all: [...deliveriesKeys.all, "proof"] as const,

  organization: (organizationId: string) =>
    [...proofKeys.all, organizationId] as const,

  delivery: (organizationId: string, deliveryId: string) =>
    [...proofKeys.organization(organizationId), deliveryId] as const,
};

export const proofQueries = {
  delivery: (organizationId: string, deliveryId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await BrokerProof.get({
          path: { deliveryId },
          throwOnError: true,
        });

        return data;
      },
      queryKey: proofKeys.delivery(organizationId, deliveryId),
      refetchInterval: REFRESH_MS,
      staleTime: STALE_MS,
    }),
};
