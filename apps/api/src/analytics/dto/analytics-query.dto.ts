import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { MAX_RANGE_DAYS } from "../analytics.constants";
import { countInclusiveDays } from "../analytics.helpers";

/** An ISO date Postgres can store: it has no year 0, which ISO allows. */
export const analyticsDateSchema = z.iso
  .date()
  .refine((date) => date >= "0001-01-01", {
    error: "Year must be 1 or later.",
  });

export const analyticsQuerySchema = z
  .object({
    from: analyticsDateSchema,
    to: analyticsDateSchema,
  })
  .refine(({ from, to }) => from <= to, {
    error: "`from` must not be after `to`.",
    path: ["to"],
  })
  .refine(({ from, to }) => countInclusiveDays(from, to) <= MAX_RANGE_DAYS, {
    error: `The range may cover at most ${MAX_RANGE_DAYS} days.`,
    path: ["to"],
  });

export class AnalyticsQueryDto extends createZodDto(analyticsQuerySchema) {}
