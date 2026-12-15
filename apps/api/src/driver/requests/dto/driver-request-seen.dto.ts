import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const driverRequestSeenResponseSchema = z.object({
  /** When the driver first opened the request. */
  seenAt: isoDateTimeSchema,
});

export class DriverRequestSeenResponseDto extends createZodDto(
  driverRequestSeenResponseSchema
) {}

export type DriverRequestSeenResponseInput = z.input<
  typeof driverRequestSeenResponseSchema
>;
