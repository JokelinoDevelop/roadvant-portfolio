import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

const stopVisitSchema = z.object({
  id: z.uuid(),
  stopId: z.uuid(),
  /** Null once the session's route was purged after the retention period. */
  sessionId: z.uuid().nullable(),
  /** Capture time of the first point inside the stop's arrival area. */
  enteredAt: isoDateTimeSchema,
  /** When the arrival dwell was satisfied. */
  confirmedAt: isoDateTimeSchema,
  /** Capture time of the last point inside; null while the truck is still there. */
  exitedAt: isoDateTimeSchema.nullable(),
  /** Latest capture time inside, for a visit still open. */
  lastInsideAt: isoDateTimeSchema,
});

const stopVisitsResponseSchema = z.object({
  data: z.array(stopVisitSchema),
});

export class StopVisitsResponseDto extends createZodDto(
  stopVisitsResponseSchema
) {}

export type StopVisitsResponseInput = z.input<typeof stopVisitsResponseSchema>;
