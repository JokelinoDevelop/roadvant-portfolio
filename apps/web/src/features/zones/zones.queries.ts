import { Zones } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

const STALE_MS = 60_000;

export const zonesKeys = {
  all: ["zones"] as const,
  organization: (organizationId: string) =>
    [...zonesKeys.all, organizationId] as const,
  lists: (organizationId: string) =>
    [...zonesKeys.organization(organizationId), "list"] as const,
  list: (organizationId: string, includeArchived: boolean) =>
    [...zonesKeys.lists(organizationId), includeArchived] as const,
  writes: (organizationId: string) =>
    [...zonesKeys.organization(organizationId), "write"] as const,
};

export const zonesQueries = {
  /** Every zone of the organization (at most a few hundred), archived ones on request. */
  list: (organizationId: string, includeArchived = false) =>
    queryOptions({
      queryKey: zonesKeys.list(organizationId, includeArchived),
      staleTime: STALE_MS,
      queryFn: async ({ signal }) => {
        const { data } = await Zones.list({
          query: { includeArchived: String(includeArchived) },
          signal,
          throwOnError: true,
        });

        return data.data;
      },
    }),
};
