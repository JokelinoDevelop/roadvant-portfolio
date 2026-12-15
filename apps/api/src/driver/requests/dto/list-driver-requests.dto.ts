import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import {
  paginatedResponseSchema,
  paginationSchema,
} from "@/common/schemas/pagination.schema";
import { driverListItemSchema } from "@/driver/reads/driver-read.schema";

export const driverRequestListQuerySchema = paginationSchema
  .extend({
    /**
     * `expiring_soon`: open requests that expire within the next 24 hours, soonest first.
     * `near_me`: open requests whose first pickup is within 100 miles of
     * `latitude`/`longitude` (both required), nearest first.
     */
    view: z
      .enum(["requests", "expiring_soon", "near_me", "active", "history"])
      .optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
  })
  .refine(
    ({ view, latitude, longitude }) =>
      (view === "near_me") ===
      (latitude !== undefined && longitude !== undefined),
    {
      message:
        "latitude and longitude are required for near_me, and only for it",
      path: ["view"],
    }
  );

export class DriverRequestListQueryDto extends createZodDto(
  driverRequestListQuerySchema
) {}

export const driverRequestListResponseSchema =
  paginatedResponseSchema(driverListItemSchema);

export class DriverRequestListResponseDto extends createZodDto(
  driverRequestListResponseSchema
) {}

export type DriverRequestListResponseInput = z.input<
  typeof driverRequestListResponseSchema
>;
