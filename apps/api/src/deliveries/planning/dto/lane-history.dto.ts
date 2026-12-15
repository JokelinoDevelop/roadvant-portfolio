import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

const laneEndText = z.string().trim().min(1).max(100).optional();

/**
 * A lane as the composer knows it: the customer, and each end by the saved
 * location it was picked from and/or its city and region. Either identifies
 * an end; given both, a past stop matching either counts.
 */
export const laneHistoryQuerySchema = z
  .object({
    customerId: z.uuid(),
    pickupLocationId: z.uuid().optional(),
    pickupCity: laneEndText,
    pickupRegion: laneEndText,
    dropoffLocationId: z.uuid().optional(),
    dropoffCity: laneEndText,
    dropoffRegion: laneEndText,
  })
  .superRefine((query, ctx) => {
    if (!query.pickupLocationId && !query.pickupCity) {
      ctx.addIssue({
        code: "custom",
        path: ["pickupCity"],
        message: "Give the pickup's saved location or city",
      });
    }

    if (!query.dropoffLocationId && !query.dropoffCity) {
      ctx.addIssue({
        code: "custom",
        path: ["dropoffCity"],
        message: "Give the drop-off's saved location or city",
      });
    }
  });

export class LaneHistoryQueryDto extends createZodDto(laneHistoryQuerySchema) {}

export type LaneHistoryQuery = z.infer<typeof laneHistoryQuerySchema>;

const laneHistoryResponseSchema = z.object({
  /** The most recent booked loads on the lane with a customer rate, newest first. */
  recentLoads: z.array(
    z.object({
      deliveryId: z.uuid(),
      loadNumber: z.string(),
      rateCents: z.number().int().nonnegative(),
      createdAt: isoDateTimeSchema,
    })
  ),
  /** The range and middle of those rates; null when none has a rate. */
  rates: z
    .object({
      lowCents: z.number().int().nonnegative(),
      highCents: z.number().int().nonnegative(),
      /** The median, rounded to whole dollars. */
      suggestedCents: z.number().int().nonnegative(),
    })
    .nullable(),
  /** How many booked loads on the lane each roster driver ran, most first. */
  driverRuns: z.array(
    z.object({
      rosterDriverId: z.uuid(),
      loadCount: z.number().int().positive(),
    })
  ),
});

export class LaneHistoryResponseDto extends createZodDto(
  laneHistoryResponseSchema
) {}

export type LaneHistoryResponseInput = z.input<
  typeof laneHistoryResponseSchema
>;
