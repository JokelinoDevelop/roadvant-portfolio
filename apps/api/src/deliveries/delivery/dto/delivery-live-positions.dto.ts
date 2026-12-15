import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

import { deliveryListFiltersSchema } from "./delivery-list.dto";

export class DeliveryLivePositionsQueryDto extends createZodDto(
  deliveryListFiltersSchema
) {}

export const deliveryLivePositionsResponseSchema = z.object({
  /**
   * Active deliveries the filters select that have an open tracking session
   * with at least one saved point, newest point first.
   */
  data: z.array(
    z.object({
      deliveryId: z.uuid(),
      loadNumber: z.string(),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      /** When the driver's phone captured this point. */
      capturedAt: isoDateTimeSchema,
      /** Minutes stopped away from every stop and zone (20 or more); null otherwise. */
      stoppedMinutes: z.number().int().nonnegative().nullable(),
    })
  ),
  /**
   * The geocoded stops of the deliveries the filters select, in plan order
   * per delivery, so the board can show where the loads go when no truck
   * reports a position. Empty while any truck reports.
   */
  plannedStops: z.array(
    z.object({
      deliveryId: z.uuid(),
      loadNumber: z.string(),
      stopId: z.uuid(),
      position: z.number().int(),
      type: z.enum(["pickup", "dropoff"]),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
  ),
});

export class DeliveryLivePositionsResponseDto extends createZodDto(
  deliveryLivePositionsResponseSchema
) {}

export type DeliveryLivePositionsResponseInput = z.input<
  typeof deliveryLivePositionsResponseSchema
>;
