import { Accessorials } from "@roadvant/api-client";
import type { DeliveryAccessorialsResponseDtoOutput } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

import { deliveriesKeys } from "../deliveries.queries";

export type DeliveryAccessorials = DeliveryAccessorialsResponseDtoOutput;

export type Accessorial = DeliveryAccessorials["accessorials"][number];

export type AccessorialStop = DeliveryAccessorials["stops"][number];

/** Receipt links are presigned for 15 minutes, as proof links are. */
const STALE_MS = 5 * 60 * 1000;

const REFRESH_MS = 10 * 60 * 1000;

export const accessorialsKeys = {
  all: [...deliveriesKeys.all, "accessorials"] as const,

  organization: (organizationId: string) =>
    [...accessorialsKeys.all, organizationId] as const,

  delivery: (organizationId: string, deliveryId: string) =>
    [...accessorialsKeys.organization(organizationId), deliveryId] as const,

  /** Mutation key for every decision on a delivery's charges. */
  decisions: (organizationId: string, deliveryId: string) =>
    [
      ...accessorialsKeys.delivery(organizationId, deliveryId),
      "decide",
    ] as const,
};

export const accessorialsQueries = {
  delivery: (organizationId: string, deliveryId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await Accessorials.list({
          path: { deliveryId },
          throwOnError: true,
        });

        return data;
      },
      queryKey: accessorialsKeys.delivery(organizationId, deliveryId),
      refetchInterval: REFRESH_MS,
      staleTime: STALE_MS,
    }),
};
