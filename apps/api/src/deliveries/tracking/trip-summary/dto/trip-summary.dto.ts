import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

const wholeMinutesSchema = z.number().int().nonnegative();

export const tripStopVisitSchema = z.object({
  stopId: z.uuid(),
  arrivedAt: isoDateTimeSchema.nullable(),
  departedAt: isoDateTimeSchema.nullable(),
  dwellMinutes: wholeMinutesSchema
    .nullable()
    .describe("Null until both arrival and departure are recorded"),
  arrivalTiming: z
    .enum(["early", "on_time", "late"])
    .nullable()
    .describe("Null without an arrival or without an appointment window"),
});

export const tripSummaryResponseSchema = z.object({
  inProgress: z
    .boolean()
    .describe("True while the delivery is active; figures cover up to now"),
  trackedFrom: isoDateTimeSchema
    .nullable()
    .describe("First reliable sample; null without usable samples"),
  trackedUntil: isoDateTimeSchema
    .nullable()
    .describe("Last reliable sample; null without usable samples"),
  distanceMeters: z
    .number()
    .int()
    .nonnegative()
    .describe("Straight lines between reliable samples within each session"),
  drivingMinutes: wholeMinutesSchema,
  stoppedMinutes: wholeMinutesSchema.describe(
    "Time spent within 150 m of one place for at least 5 minutes"
  ),
  untrackedMinutes: wholeMinutesSchema.describe(
    "Silences over 10 minutes while the truck moved"
  ),
  stopPeriodCount: z.number().int().nonnegative(),
  sampleCount: z.number().int().nonnegative(),
  discardedSampleCount: z
    .number()
    .int()
    .nonnegative()
    .describe("Samples ignored for poor accuracy or impossible jumps"),
  stops: z.array(tripStopVisitSchema).describe("Current stops in plan order"),
  routeHistoryRemovedAt: isoDateTimeSchema
    .nullable()
    .describe(
      "When the recorded route was purged after the retention period; the figures above were saved then"
    ),
});

export class TripSummaryResponseDto extends createZodDto(
  tripSummaryResponseSchema
) {}

export type TripSummaryResponseInput = z.input<
  typeof tripSummaryResponseSchema
>;
