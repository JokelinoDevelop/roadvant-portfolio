import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const driverPathResponseSchema = z.object({
  data: z.array(
    z.object({
      sessionId: z.uuid(),
      capturedAt: isoDateTimeSchema,
      latitude: z.number(),
      longitude: z.number(),
    })
  ),
  /** True when older points exist beyond the returned latest window. */
  truncated: z.boolean(),
});

export class DriverPathResponseDto extends createZodDto(
  driverPathResponseSchema
) {}

export type DriverPathResponseInput = z.input<typeof driverPathResponseSchema>;
