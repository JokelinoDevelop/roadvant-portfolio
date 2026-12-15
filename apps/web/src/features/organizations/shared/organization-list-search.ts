import { sortDirectionValidator } from "@roadvant/shared";
import type { ISortDirection } from "@roadvant/shared";
import { z } from "zod";

import type { OrganizationListQueryParams } from "../organizations.types";

export type IOrganizationSortByField = NonNullable<
  NonNullable<OrganizationListQueryParams>["sortBy"]
>;

export const organizationSortFields = [
  "createdAt",
  "name",
] satisfies IOrganizationSortByField[];

export const organizationSortFieldItems = [
  { label: "Created", value: "createdAt" },
  { label: "Name", value: "name" },
] satisfies { label: string; value: IOrganizationSortByField }[];

/** How a direction reads for each field, e.g. "Newest first" for dates. */
export function organizationSortDirectionLabel(
  field: IOrganizationSortByField,
  direction: ISortDirection
) {
  if (field === "createdAt") {
    return direction === "asc" ? "Oldest first" : "Newest first";
  }

  return direction === "asc" ? "A → Z" : "Z → A";
}

// Newest first, so an organization just created is at the top of the list.
export const defaultOrganizationSortField: IOrganizationSortByField =
  "createdAt";

export const defaultOrganizationSortDirection: ISortDirection = "desc";

/**
 * The organizations page's search params: search, the created range, the page,
 * the tab and the order. Dates are ISO strings so they round-trip through the URL.
 */
export const organizationListSearchSchema = z.object({
  createdFrom: z.iso.datetime().optional(),
  createdTo: z.iso.datetime().optional(),
  search: z.string().default(""),
  page: z.coerce.number().default(1),
  pageSize: z.coerce.number().default(10),
  deleting: z.boolean().default(false),
  sort: sortDirectionValidator.default(defaultOrganizationSortDirection),
  sortBy: z.enum(organizationSortFields).default(defaultOrganizationSortField),
});

export type OrganizationListSearch = z.infer<
  typeof organizationListSearchSchema
>;

/** What narrows both tabs alike: the search and the created range. */
export type OrganizationViewCountFilters = Pick<
  OrganizationListSearch,
  "createdFrom" | "createdTo" | "search"
>;

/** The list request for the page's search params. */
export function toOrganizationsListQuery({
  deleting,
  ...search
}: OrganizationListSearch): NonNullable<OrganizationListQueryParams> {
  return { ...search, deleting: deleting ? "true" : undefined };
}
