import { BrokerDocuments } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

import { deliveriesKeys } from "../deliveries.queries";

export const documentsKeys = {
  all: [...deliveriesKeys.all, "documents"] as const,

  organization: (organizationId: string) =>
    [...documentsKeys.all, organizationId] as const,

  delivery: (organizationId: string, deliveryId: string) =>
    [...documentsKeys.organization(organizationId), deliveryId] as const,

  download: (organizationId: string, deliveryId: string, documentId: string) =>
    [
      ...documentsKeys.delivery(organizationId, deliveryId),
      documentId,
      "download",
    ] as const,
};

/** Download links live five minutes; reuse one only while it has time left. */
const DOWNLOAD_STALE_MS = 3 * 60 * 1000;

export const documentsQueries = {
  delivery: (organizationId: string, deliveryId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await BrokerDocuments.list({
          path: { deliveryId },
          throwOnError: true,
        });

        return data.data;
      },
      queryKey: documentsKeys.delivery(organizationId, deliveryId),
      staleTime: 60 * 1000,
    }),

  download: (organizationId: string, deliveryId: string, documentId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await BrokerDocuments.downloadUrl({
          path: { deliveryId, documentId },
          throwOnError: true,
        });

        return data;
      },
      queryKey: documentsKeys.download(organizationId, deliveryId, documentId),
      staleTime: DOWNLOAD_STALE_MS,
      gcTime: DOWNLOAD_STALE_MS,
    }),
};
