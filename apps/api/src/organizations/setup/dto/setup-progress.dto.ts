import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

/**
 * How far an organization is through its first-run setup. Every step is
 * derived from records that exist; only the dismissal is stored.
 */
export const setupProgressResponseSchema = z.object({
  /** When an owner or manager hid the guide; null while it is shown. */
  dismissedAt: isoDateTimeSchema.nullable(),
  /** True once a carrier or a roster driver exists. */
  hasCarrierOrDriver: z.boolean(),
  hasCustomer: z.boolean(),
  hasDelivery: z.boolean(),
  hasDriverRequest: z.boolean(),
  /** True with a second member or once any invitation has been sent. */
  hasTeammate: z.boolean(),
  /** The newest delivery, where the driver-request step sends the user. */
  latestDeliveryId: z.uuid().nullable(),
});

export class SetupProgressResponseDto extends createZodDto(
  setupProgressResponseSchema
) {}

/**
 * What the handler returns — the pre-serialization side of the response schema
 * (dates still `Date`).
 */
export type ISetupProgressResponseInput = z.input<
  typeof setupProgressResponseSchema
>;
