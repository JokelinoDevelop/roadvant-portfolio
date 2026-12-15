import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

/** The next stop's projected arrival, exposed only while it can be trusted. */
export const nextStopEtaSchema = z.object({
  at: isoDateTimeSchema,
  /** Capture time of the driver location the ETA was routed from. */
  basedOnLocationAt: isoDateTimeSchema,
  /**
   * Whole minutes late past the appointment window's end (positive) or early
   * before its start (negative); 0 inside the window; null without a window.
   */
  minutesFromWindow: z.number().int().nullable(),
});
