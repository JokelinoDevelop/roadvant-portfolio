// oxlint-disable promise/prefer-await-to-then -- These are Zod fallback schemas, not promises.
// Defaults keep every param optional in links; catch drops invalid URL input.
import { z } from "zod";

export const rosterDriverSortFields = [
  "name",
  "completedLoads",
  "onTimePercent",
] as const;

export type RosterDriverSortField = (typeof rosterDriverSortFields)[number];

export const rosterDriverSortFieldItems: {
  value: RosterDriverSortField;
  label: string;
}[] = [
  { label: "Name", value: "name" },
  { label: "Loads completed", value: "completedLoads" },
  { label: "On time", value: "onTimePercent" },
];

/** A name reads A to Z first; a figure is wanted best first. */
export function rosterDriverSortDefaultDirection(field: RosterDriverSortField) {
  return field === "name" ? ("asc" as const) : ("desc" as const);
}

export function rosterDriverSortDirectionLabel(
  field: RosterDriverSortField,
  direction: "asc" | "desc"
) {
  if (field === "name") {
    return direction === "asc" ? "A → Z" : "Z → A";
  }

  return direction === "desc" ? "Highest first" : "Lowest first";
}

export const rosterDriverListSearchSchema = z.object({
  page: z.coerce.number().int().min(1).default(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10).catch(10),
  search: z.string().trim().max(100).default("").catch(""),
  /** "all" shows every driver whatever they are doing. */
  availability: z
    .enum(["all", "free", "pending_request", "on_load"])
    .default("all")
    .catch("all"),
  /** The archived roster instead of the current one. */
  archived: z.boolean().default(false).catch(false),
  sort: z.enum(["asc", "desc"]).default("asc").catch("asc"),
  sortBy: z.enum(rosterDriverSortFields).default("name").catch("name"),
  /** The roster as a table, or as a map with its drivers listed beside it. */
  layout: z.enum(["list", "map"]).default("list").catch("list"),
});

export type RosterDriverListSearch = z.infer<
  typeof rosterDriverListSearchSchema
>;

/** The most drivers the map layout lists at once: the API's largest page. */
export const MAP_LAYOUT_DRIVERS = 100;

/**
 * The map layout's list: every current driver the search and tab match, on
 * one page, since a map has no pages and archived drivers have no place.
 */
export function rosterDriverMapSearch(
  search: RosterDriverListSearch
): RosterDriverListSearch {
  return {
    ...search,
    archived: false,
    page: 1,
    pageSize: MAP_LAYOUT_DRIVERS,
  };
}
