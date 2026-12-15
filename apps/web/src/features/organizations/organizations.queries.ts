import { Organizations, Users } from "@roadvant/api-client";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import type { OrganizationListQueryParams } from "./organizations.types";
import type { OrganizationViewCountFilters } from "./shared/organization-list-search";

export const organizationsKeys = {
  all: ["organizations"] as const,

  list: (params: OrganizationListQueryParams) =>
    [...organizationsKeys.lists(), params] as const,

  lists: () => [...organizationsKeys.all, "list"] as const,

  overview: (organizationId: string) =>
    [...organizationsKeys.all, "overview", organizationId] as const,

  viewCounts: (filters: OrganizationViewCountFilters) =>
    [...organizationsKeys.lists(), "view-counts", filters] as const,

  loggedInUserOrganizations: () =>
    [...organizationsKeys.all, "logged-in-user-organizations"] as const,
};

export const organizationsQueries = {
  list: (params: OrganizationListQueryParams) =>
    queryOptions({
      placeholderData: keepPreviousData,
      queryFn: async () => {
        const { data } = await Organizations.findAll({
          query: params,
          throwOnError: true,
        });

        return data;
      },
      queryKey: organizationsKeys.list(params),
      staleTime: 5 * 60 * 1000, // milliseconds
    }),
  /** One organization as the platform admin sees it, with its members. */
  overview: (organizationId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await Organizations.findOverview({
          path: { id: organizationId },
          throwOnError: true,
        });

        return data;
      },
      queryKey: organizationsKeys.overview(organizationId),
      staleTime: 60 * 1000, // milliseconds
    }),
  /**
   * How many organizations each tab holds under the current search and filter. Each total
   * comes from the list itself, asked for one row, so a tab's number always
   * matches the rows it opens.
   */
  viewCounts: (filters: OrganizationViewCountFilters) =>
    queryOptions({
      placeholderData: keepPreviousData,
      queryFn: async () => {
        const [all, deleting] = await Promise.all([
          countOrganizations(filters),
          countOrganizations({ ...filters, deleting: "true" }),
        ]);

        return { all, deleting };
      },
      queryKey: organizationsKeys.viewCounts(filters),
      staleTime: 5 * 60 * 1000, // milliseconds
    }),
  listLoggedInUserOrganizations: () =>
    queryOptions({
      queryFn: async () => {
        const { data } = await Users.getLoggedInUserOrganizations({
          throwOnError: true,
        });

        return data;
      },
      queryKey: organizationsKeys.loggedInUserOrganizations(),
      staleTime: 10 * 60 * 1000, // 10 minutes
    }),
};

/** A tab's total: the list under that tab's filters, asked for one row. */
async function countOrganizations(
  filters: OrganizationViewCountFilters &
    Pick<NonNullable<OrganizationListQueryParams>, "deleting">
) {
  const { data } = await Organizations.findAll({
    query: { ...filters, page: 1, pageSize: 1 },
    throwOnError: true,
  });

  return data.meta.total;
}
