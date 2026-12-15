// oxlint-disable promise/prefer-await-to-then -- These are Zod fallback schemas, not promises.
// Defaults keep every param optional in links; catch drops invalid URL input.
import type { CustomersControllerListData } from "@roadvant/api-client";
import { z } from "zod";

export const customerSortFields = [
  "name",
  "loadCount",
  "onTimePercent",
  "lastLoadAt",
] as const;

export type CustomerSortField = (typeof customerSortFields)[number];

export const customerSortFieldItems: {
  value: CustomerSortField;
  label: string;
}[] = [
  { label: "Name", value: "name" },
  { label: "Loads", value: "loadCount" },
  { label: "On time", value: "onTimePercent" },
  { label: "Last load", value: "lastLoadAt" },
];

/** A name reads A to Z first; a figure or a date is wanted best first. */
export function customerSortDefaultDirection(field: CustomerSortField) {
  return field === "name" ? ("asc" as const) : ("desc" as const);
}

export function customerSortDirectionLabel(
  field: CustomerSortField,
  direction: "asc" | "desc"
) {
  if (field === "name") {
    return direction === "asc" ? "A → Z" : "Z → A";
  }

  if (field === "lastLoadAt") {
    return direction === "desc" ? "Newest first" : "Oldest first";
  }

  return direction === "desc" ? "Highest first" : "Lowest first";
}

export const customerListSearchSchema = z.object({
  page: z.coerce.number().int().min(1).default(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10).catch(10),
  search: z.string().trim().max(100).default("").catch(""),
  status: z.enum(["active", "archived"]).default("active").catch("active"),
  /** Only customers on no team, for owners and managers placing them. */
  withoutTeam: z.boolean().default(false).catch(false),
  sort: z.enum(["asc", "desc"]).default("asc").catch("asc"),
  sortBy: z.enum(customerSortFields).default("name").catch("name"),
});

export type CustomerListSearch = z.infer<typeof customerListSearchSchema>;

/** The tabs: current customers, those of them on no team, and the archive. */
export type CustomerView = "active" | "noTeam" | "archived";

export function customerViewOf(search: CustomerListSearch): CustomerView {
  if (search.status === "archived") {
    return "archived";
  }

  return search.withoutTeam ? "noTeam" : "active";
}

/** The part of the URL a tab sets. */
export const customerViewSearch = {
  active: { status: "active", withoutTeam: false },
  archived: { status: "archived", withoutTeam: false },
  noTeam: { status: "active", withoutTeam: true },
} as const satisfies Record<
  CustomerView,
  Pick<CustomerListSearch, "status" | "withoutTeam">
>;

/** The list request for the page's search; the API reads booleans as text. */
export function toCustomerListQuery({
  withoutTeam,
  ...search
}: CustomerListSearch): NonNullable<CustomersControllerListData["query"]> {
  return withoutTeam ? { ...search, withoutTeam: "true" } : search;
}
