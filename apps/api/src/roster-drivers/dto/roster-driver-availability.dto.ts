import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

/**
 * - `free`: no load in progress and no open offer.
 * - `pending_request`: offered a load they have not answered yet.
 * - `on_load`: running a load they accepted.
 */
export const ROSTER_DRIVER_AVAILABILITIES = [
  "free",
  "pending_request",
  "on_load",
] as const;

export type RosterDriverAvailabilityStatus =
  (typeof ROSTER_DRIVER_AVAILABILITIES)[number];

/** Derived from the driver's open loads when read; never stored. */
export const rosterDriverAvailabilitySchema = z.object({
  status: z.enum(ROSTER_DRIVER_AVAILABILITIES),
  /** The load being run or offered; null when free. */
  delivery: z.object({ id: z.uuid(), loadNumber: z.string() }).nullable(),
  /** The newest location from the load's live tracking; null when not tracking. */
  lastLocationAt: isoDateTimeSchema.nullable(),
});
