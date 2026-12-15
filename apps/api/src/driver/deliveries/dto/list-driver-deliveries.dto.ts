import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import {
  paginatedResponseSchema,
  paginationSchema,
} from "@/common/schemas/pagination.schema";
import { driverListItemSchema } from "@/driver/reads/driver-read.schema";

export const driverDeliveryListQuerySchema = paginationSchema.extend({
  view: z.enum(["active", "history"]).default("active"),
});

export class DriverDeliveryListQueryDto extends createZodDto(
  driverDeliveryListQuerySchema
) {}

export const driverDeliveryListResponseSchema =
  paginatedResponseSchema(driverListItemSchema);

export class DriverDeliveryListResponseDto extends createZodDto(
  driverDeliveryListResponseSchema
) {}

export type DriverDeliveryListResponseInput = z.input<
  typeof driverDeliveryListResponseSchema
>;
