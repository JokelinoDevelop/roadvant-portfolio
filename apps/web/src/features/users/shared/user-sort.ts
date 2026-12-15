import type { ISortDirection } from "@roadvant/shared";
import { z } from "zod";

import type { UsersListQueryParams } from "../users.types";

export type IUserSortByField = NonNullable<
  NonNullable<UsersListQueryParams>["sortBy"]
>;

export const userSortFields = [
  "name",
  "email",
  "role",
  "createdAt",
  "lastActiveAt",
] satisfies IUserSortByField[];

export const userSortFieldSchema = z.enum(userSortFields);

export const userSortFieldLabels: Record<IUserSortByField, string> = {
  createdAt: "Joined",
  email: "Email",
  lastActiveAt: "Last active",
  name: "Name",
  role: "Role",
};

export const userSortFieldItems = userSortFields.map((field) => ({
  label: userSortFieldLabels[field],
  value: field,
}));

/** How a direction reads for each field, e.g. "Newest first" for dates. */
export function userSortDirectionLabel(
  field: IUserSortByField,
  direction: ISortDirection
) {
  if (field === "createdAt" || field === "lastActiveAt") {
    return direction === "asc" ? "Oldest first" : "Newest first";
  }

  return direction === "asc" ? "A → Z" : "Z → A";
}

export const defaultUserSortField: IUserSortByField = "name";

export const defaultSortDirection: ISortDirection = "asc";
