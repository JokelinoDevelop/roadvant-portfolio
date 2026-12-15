import { z } from "zod";

export const SORT_DIRECTIONS = ["asc", "desc"] as const;

export const sortDirectionValidator = z.enum(SORT_DIRECTIONS);

export const SORT_DIRECTION_LABELS: Record<ISortDirection, string> = {
  asc: "Ascending",
  desc: "Descending",
};

export type ISortDirection = z.infer<typeof sortDirectionValidator>;
