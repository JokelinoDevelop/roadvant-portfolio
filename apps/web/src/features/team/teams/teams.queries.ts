import { Teams } from "@roadvant/api-client";
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";

/** The newest activity page has no cursor; older pages carry the previous `nextCursor`. */
const NEWEST_PAGE = "";

export const teamsKeys = {
  all: ["teams"] as const,
  organization: (organizationId: string) =>
    [...teamsKeys.all, organizationId] as const,
  list: (organizationId: string) =>
    [...teamsKeys.organization(organizationId), "list"] as const,
  details: (organizationId: string) =>
    [...teamsKeys.organization(organizationId), "detail"] as const,
  detail: (organizationId: string, teamId: string) =>
    [...teamsKeys.details(organizationId), teamId] as const,
  customers: (organizationId: string, teamId: string) =>
    [...teamsKeys.detail(organizationId, teamId), "customers"] as const,
  access: (organizationId: string) =>
    [...teamsKeys.organization(organizationId), "access"] as const,
  activity: (organizationId: string, teamId: string) =>
    [...teamsKeys.organization(organizationId), "activity", teamId] as const,
};

export const teamsQueries = {
  list: (organizationId: string) =>
    queryOptions({
      queryKey: teamsKeys.list(organizationId),
      queryFn: async ({ signal }) => {
        const { data } = await Teams.list({ signal, throwOnError: true });

        return data.data;
      },
      staleTime: 60 * 1000,
    }),
  detail: (organizationId: string, teamId: string) =>
    queryOptions({
      queryKey: teamsKeys.detail(organizationId, teamId),
      queryFn: async ({ signal }) => {
        const { data } = await Teams.get({
          path: { id: teamId },
          signal,
          throwOnError: true,
        });

        return data;
      },
      staleTime: 60 * 1000,
    }),
  /** The team's active customers the viewer can see, with their open loads. */
  customers: (organizationId: string, teamId: string) =>
    queryOptions({
      queryKey: teamsKeys.customers(organizationId, teamId),
      queryFn: async ({ signal }) => {
        const { data } = await Teams.listCustomers({
          path: { id: teamId },
          signal,
          throwOnError: true,
        });

        return data.data;
      },
      staleTime: 60 * 1000,
    }),
  /** The viewer's own customer access and teams. Read on every protected page. */
  access: (organizationId: string) =>
    queryOptions({
      queryKey: teamsKeys.access(organizationId),
      queryFn: async ({ signal }) => {
        const { data } = await Teams.getAccess({ signal, throwOnError: true });

        return data;
      },
      staleTime: 60 * 1000,
    }),
  /** One team's changes, newest first, a page at a time. */
  activity: (organizationId: string, teamId: string) =>
    infiniteQueryOptions({
      queryKey: teamsKeys.activity(organizationId, teamId),
      queryFn: async ({ pageParam, signal }) => {
        const { data } = await Teams.listActivity({
          query: {
            cursor: pageParam === NEWEST_PAGE ? undefined : pageParam,
            limit: 20,
            teamId,
          },
          signal,
          throwOnError: true,
        });

        return data;
      },
      initialPageParam: NEWEST_PAGE,
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      staleTime: 30 * 1000,
    }),
};
