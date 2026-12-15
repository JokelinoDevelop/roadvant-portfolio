import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

const recentCustomersResponseSchema = z.object({
  /** Current customers by their newest load, newest first. */
  data: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      lastLoadAt: isoDateTimeSchema,
    })
  ),
});

export class RecentCustomersResponseDto extends createZodDto(
  recentCustomersResponseSchema
) {}

export type RecentCustomersResponseInput = z.input<
  typeof recentCustomersResponseSchema
>;
