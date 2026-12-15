import { OrganizationExport } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

/** While an export is being prepared, check again this often. */
const PENDING_REFRESH_MS = 5000;

export const organizationExportKeys = {
  all: ["organization-export"] as const,
  latest: (organizationId: string) =>
    [...organizationExportKeys.all, organizationId, "latest"] as const,
};

export const organizationExportQueries = {
  /** The organization's latest export; polled while it is pending. */
  latest: (organizationId: string) =>
    queryOptions({
      queryFn: async ({ signal }) => {
        const { data } = await OrganizationExport.getLatest({
          signal,
          throwOnError: true,
        });

        return data;
      },
      queryKey: organizationExportKeys.latest(organizationId),
      refetchInterval: (query) =>
        query.state.data?.export?.status === "pending"
          ? PENDING_REFRESH_MS
          : false,
    }),
};
