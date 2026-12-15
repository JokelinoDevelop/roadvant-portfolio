import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { driverDetailResponseSchema } from "@/driver/reads/driver-read.schema";

export const driverDeliveryDetailResponseSchema = driverDetailResponseSchema;

export class DriverDeliveryDetailResponseDto extends createZodDto(
  driverDeliveryDetailResponseSchema
) {}

export type DriverDeliveryDetailResponseInput = z.input<
  typeof driverDeliveryDetailResponseSchema
>;
