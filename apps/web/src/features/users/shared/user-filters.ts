import { z } from "zod";

import type { UsersListQueryParams } from "../users.types";

/** The directory's tabs: everyone, or one group worth a closer look. */
export const userViews = [
  "all",
  "active",
  "admins",
  "banned",
  "unverified",
] as const;

export type IUserView = (typeof userViews)[number];

export const userViewItems = [
  { label: "All", value: "all" },
  { label: "Active this week", value: "active" },
  { label: "Admins", value: "admins" },
  { label: "Banned", value: "banned" },
  { label: "Unverified", value: "unverified" },
] as const satisfies { label: string; value: IUserView }[];

// Filter search-param shape, shared by the route's `validateSearch` and the
// list query. Dates are stored as ISO strings so they round-trip through the URL.
export const userFiltersSearchSchema = {
  createdFrom: z.iso.datetime().optional(),
  createdTo: z.iso.datetime().optional(),
  view: z.enum(userViews).default("all"),
};

type UserListSearch = {
  search: string;
  page: number;
  pageSize: number;
  sort: NonNullable<UsersListQueryParams>["sort"];
  sortBy: NonNullable<UsersListQueryParams>["sortBy"];
  view: IUserView;
  createdFrom?: string;
  createdTo?: string;
};

/** What narrows every tab alike: the search and the joined range. */
export type UserViewCountFilters = Pick<
  UserListSearch,
  "createdFrom" | "createdTo" | "search"
>;

const viewFilters: Record<
  IUserView,
  Pick<
    NonNullable<UsersListQueryParams>,
    "activeWithinDays" | "roles" | "status" | "verified"
  >
> = {
  active: { activeWithinDays: 7 },
  all: {},
  admins: { roles: ["admin", "superadmin"] },
  banned: { status: "banned" },
  unverified: { verified: "unverified" },
};

/**
 * The list request for the page's search params. The signed-in admin is left
 * out: their own account is managed from their profile, not here.
 */
export function toUsersListQuery({
  view,
  ...search
}: UserListSearch): NonNullable<UsersListQueryParams> {
  return { ...search, ...viewFilters[view], excludeSelf: "true" };
}

export function countActiveFilters(filters: { createdFrom?: string }) {
  return filters.createdFrom ? 1 : 0;
}
