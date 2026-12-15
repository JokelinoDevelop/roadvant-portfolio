import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

/**
 * The truck has stayed in one place away from every stop and company zone for
 * 20 minutes or more, judged from a location under 15 minutes old.
 * Information only: drivers take required breaks and rests.
 */
export const stoppedEnRouteSchema = z.object({
  /** Capture time of the first point of the stretch. */
  since: isoDateTimeSchema,
  /** Whole minutes stopped, up to the stretch's latest point. */
  minutes: z.number().int().nonnegative(),
  latitude: z.number(),
  longitude: z.number(),
});
