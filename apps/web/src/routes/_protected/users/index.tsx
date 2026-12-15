import { sortDirectionValidator } from "@roadvant/shared";
import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { z } from "zod";

import {
  toUsersListQuery,
  userFiltersSearchSchema,
} from "@/features/users/shared/user-filters";
import {
  defaultSortDirection,
  defaultUserSortField,
  userSortFieldSchema,
} from "@/features/users/shared/user-sort";
import { UsersPage } from "@/features/users/users-page";
import { usersQueries } from "@/features/users/users.queries";

const searchSchema = z.object({
  search: z.string().default(""),
  page: z.coerce.number().default(1),
  pageSize: z.coerce.number().default(10),
  sort: sortDirectionValidator.default(defaultSortDirection),
  sortBy: userSortFieldSchema.default(defaultUserSortField),
  ...userFiltersSearchSchema,
});

export const Route = createFileRoute("/_protected/users/")({
  component: RouteComponent,
  staticData: { crumb: "Users" },
  validateSearch: searchSchema,
  search: {
    middlewares: [stripSearchParams(searchSchema.parse({}))],
  },
  loaderDeps: ({ search }) => search,
  loader: ({ context, deps }) =>
    Promise.all([
      context.queryClient.query(usersQueries.list(toUsersListQuery(deps))),
      // The tabs' counts are a nicety; the list renders without them.
      context.queryClient.prefetchQuery(
        usersQueries.viewCounts({
          createdFrom: deps.createdFrom,
          createdTo: deps.createdTo,
          search: deps.search,
        })
      ),
    ]),
});

function RouteComponent() {
  return <UsersPage />;
}
