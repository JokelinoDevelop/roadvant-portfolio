import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const driverRouteStopSummarySchema = z.object({
  city: z.string().nullable(),
  region: z.string().nullable(),
  country: z.string().nullable(),
  locationName: z.string().nullable(),
  timeZone: z.string(),
  appointmentStart: isoDateTimeSchema.nullable(),
  appointmentEnd: isoDateTimeSchema.nullable(),
});
