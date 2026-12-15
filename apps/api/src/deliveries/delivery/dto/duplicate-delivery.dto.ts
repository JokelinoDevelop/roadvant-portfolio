import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const duplicateDeliverySchema = z.strictObject({
  /** Load numbers are unique per organization, so the copy needs its own. */
  loadNumber: z.string().trim().min(1).max(100),
});

export class DuplicateDeliveryDto extends createZodDto(
  duplicateDeliverySchema
) {}

export type DuplicateDeliveryInput = z.infer<typeof duplicateDeliverySchema>;
