import { TrackingLinks } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

export const trackingLinksKeys = {
  all: ["tracking-links"] as const,

  lists: () => [...trackingLinksKeys.all, "list"] as const,

  list: (organizationId: string, deliveryId: string) =>
    [...trackingLinksKeys.lists(), organizationId, deliveryId] as const,
};

export const trackingLinksQueries = {
  list: (organizationId: string, deliveryId: string) =>
    queryOptions({
      queryFn: async ({ signal }) => {
        const { data } = await TrackingLinks.list({
          path: { deliveryId },
          signal,
          throwOnError: true,
        });

        return data;
      },
      queryKey: trackingLinksKeys.list(organizationId, deliveryId),
      staleTime: 30 * 1000, // milliseconds
    }),
};
