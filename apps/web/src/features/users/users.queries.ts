import { Users } from "@roadvant/api-client";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import type { IUserView, UserViewCountFilters } from "./shared/user-filters";
import type { UsersListQueryParams } from "./users.types";

export const usersKeys = {
  all: ["users"] as const,

  detail: (userId: string) => [...usersKeys.all, "detail", userId] as const,

  list: (params: UsersListQueryParams) =>
    [...usersKeys.lists(), params] as const,

  lists: () => [...usersKeys.all, "list"] as const,

  viewCounts: (filters: UserViewCountFilters) =>
    [...usersKeys.lists(), "view-counts", filters] as const,
};

export const usersQueries = {
  /** One user as the directory shows them, with their organizations. */
  detail: (userId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data } = await Users.findOne({
          path: { id: userId },
          throwOnError: true,
        });

        return data;
      },
      queryKey: usersKeys.detail(userId),
      staleTime: 60 * 1000, // milliseconds
    }),

  list: (params: UsersListQueryParams) =>
    queryOptions({
      placeholderData: keepPreviousData,
      queryFn: async () => {
        const { data } = await Users.findAll({
          query: params,
          throwOnError: true,
        });

        return data;
      },
      queryKey: usersKeys.list(params),
      staleTime: 5 * 60 * 1000, // milliseconds
    }),

  /**
   * How many users each tab holds under the current search and filters, from
   * one request that applies the list's own rules.
   */
  viewCounts: (filters: UserViewCountFilters) =>
    queryOptions({
      placeholderData: keepPreviousData,
      queryFn: async () => {
        const { data: counts } = await Users.countByGroup({
          query: { ...filters, excludeSelf: "true" },
          throwOnError: true,
        });

        return {
          active: counts.activeLast7Days,
          admins: counts.admins,
          all: counts.total,
          banned: counts.banned,
          unverified: counts.unverified,
        } satisfies Record<IUserView, number>;
      },
      queryKey: usersKeys.viewCounts(filters),
      staleTime: 5 * 60 * 1000, // milliseconds
    }),
};
