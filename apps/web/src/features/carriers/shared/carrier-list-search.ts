// oxlint-disable promise/prefer-await-to-then -- These are Zod fallback schemas, not promises.
// Defaults keep every param optional in links; catch drops invalid URL input.
import { z } from "zod";

export const carrierSortFields = [
  "name",
  "completedLoads",
  "onTimePercent",
] as const;

export type CarrierSortField = (typeof carrierSortFields)[number];

export const carrierSortFieldItems: {
  value: CarrierSortField;
  label: string;
}[] = [
  { label: "Name", value: "name" },
  { label: "Loads completed", value: "completedLoads" },
  { label: "On time", value: "onTimePercent" },
];

/** A name reads A to Z first; a figure is wanted best first. */
export function carrierSortDefaultDirection(field: CarrierSortField) {
  return field === "name" ? ("asc" as const) : ("desc" as const);
}

export function carrierSortDirectionLabel(
  field: CarrierSortField,
  direction: "asc" | "desc"
) {
  if (field === "name") {
    return direction === "asc" ? "A → Z" : "Z → A";
  }

  return direction === "desc" ? "Highest first" : "Lowest first";
}

export const carrierListSearchSchema = z.object({
  page: z.coerce.number().int().min(1).default(1).catch(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10).catch(10),
  search: z.string().trim().max(100).default("").catch(""),
  /** "all" shows active and blocked carriers together. */
  status: z.enum(["all", "active", "blocked"]).default("all").catch("all"),
  /** The archived directory instead of the current one. */
  archived: z.boolean().default(false).catch(false),
  sort: z.enum(["asc", "desc"]).default("asc").catch("asc"),
  sortBy: z.enum(carrierSortFields).default("name").catch("name"),
});

export type CarrierListSearch = z.infer<typeof carrierListSearchSchema>;
