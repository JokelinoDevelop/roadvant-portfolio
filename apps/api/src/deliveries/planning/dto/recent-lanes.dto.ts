import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const recentLanesQuerySchema = z.object({
  customerId: z.uuid(),
});

export class RecentLanesQueryDto extends createZodDto(recentLanesQuerySchema) {}

export type RecentLanesQuery = z.infer<typeof recentLanesQuerySchema>;

const laneEndSchema = z.object({
  /** The saved location the stop was picked from; null for a typed address. */
  customerLocationId: z.uuid().nullable(),
  locationName: z.string().nullable(),
  city: z.string().nullable(),
  region: z.string().nullable(),
});

const recentLaneSchema = z.object({
  pickup: laneEndSchema,
  dropoff: laneEndSchema,
  /** Booked loads on the lane in the last year. */
  loadCount: z.number().int().positive(),
  lastLoadAt: isoDateTimeSchema,
  /** The newest load on the lane, to copy its stops and freight from. */
  latestDeliveryId: z.uuid(),
  /** The roster driver who ran the lane most; null when only carriers did. */
  usualDriver: z
    .object({
      rosterDriverId: z.uuid(),
      name: z.string(),
      runCount: z.number().int().positive(),
    })
    .nullable(),
  /** The median of the lane's recent customer rates; null without one or without `rate:read`. */
  rateCents: z.number().int().nonnegative().nullable(),
  /** The median of what roster drivers were paid; null without one or without `rate:read`. */
  driverPayCents: z.number().int().nonnegative().nullable(),
});

const recentLanesResponseSchema = z.object({
  /** The customer's most used lanes over the last year, most used first. */
  data: z.array(recentLaneSchema),
});

export class RecentLanesResponseDto extends createZodDto(
  recentLanesResponseSchema
) {}

export type RecentLanesResponseInput = z.input<
  typeof recentLanesResponseSchema
>;

export type RecentLane = z.input<typeof recentLaneSchema>;
