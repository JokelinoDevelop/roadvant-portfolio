import { CARRIER_STATUSES } from "@roadvant/shared/carriers";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

/** The hired carrier as it is now; null when the organization moves the load itself. */
export const deliveryCarrierSummarySchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    mcNumber: z.string().nullable(),
    status: z.enum(CARRIER_STATUSES),
    archivedAt: isoDateTimeSchema.nullable(),
  })
  .nullable();

/** The organization's own driver who runs the load as they are now; null otherwise. */
export const deliveryRosterDriverSummarySchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    archivedAt: isoDateTimeSchema.nullable(),
  })
  .nullable();

/**
 * What the broker pays the carrier or its own driver, and the margin it leaves. All are null
 * when unknown and always null for actors who cannot read rates.
 */
export const carrierPayFields = {
  carrierRateCents: z.number().int().nonnegative().nullable(),
  /** What the organization pays its own driver for the load. */
  driverPayCents: z.number().int().nonnegative().nullable(),
  /**
   * Customer rate minus what moving the load costs (carrier pay, or driver
   * pay for a roster driver's load); negative for a load moved at a loss.
   */
  marginCents: z.number().int().nullable(),
};

export const equipmentNumberFields = {
  truckNumber: z.string().nullable(),
  trailerNumber: z.string().nullable(),
};
