import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { MAX_RANGE_DAYS } from "../analytics.constants";
import { countInclusiveDays } from "../analytics.helpers";
import { analyticsDateSchema } from "./analytics-query.dto";

/**
 * An optional period on the organization's calendar. Without one the
 * performance is all-time; `from` and `to` are given together or not at all.
 */
export const customerPerformanceQuerySchema = z
  .object({
    from: analyticsDateSchema.optional(),
    to: analyticsDateSchema.optional(),
  })
  .refine(({ from, to }) => (from === undefined) === (to === undefined), {
    error: "Send `from` and `to` together.",
    path: ["to"],
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    error: "`from` must not be after `to`.",
    path: ["to"],
  })
  .refine(
    ({ from, to }) =>
      !from || !to || countInclusiveDays(from, to) <= MAX_RANGE_DAYS,
    {
      error: `The range may cover at most ${MAX_RANGE_DAYS} days.`,
      path: ["to"],
    }
  );

export class CustomerPerformanceQueryDto extends createZodDto(
  customerPerformanceQuerySchema
) {}
