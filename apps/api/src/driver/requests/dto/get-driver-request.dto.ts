import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { driverDetailResponseSchema } from "@/driver/reads/driver-read.schema";

export const driverRequestDetailResponseSchema = driverDetailResponseSchema;

export class DriverRequestDetailResponseDto extends createZodDto(
  driverRequestDetailResponseSchema
) {}

export type DriverRequestDetailResponseInput = z.input<
  typeof driverRequestDetailResponseSchema
>;
