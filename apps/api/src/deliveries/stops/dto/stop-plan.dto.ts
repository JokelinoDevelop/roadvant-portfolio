import { geofenceShapeSchema } from "@roadvant/shared/geofence";
import { MAX_STOPS_PER_DELIVERY } from "@roadvant/shared/stop-limits";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { deliveryStopType } from "@/core/database/schemas";

export const optionalText = (max: number) =>
  z.string().trim().max(max).nullable().optional();

export const stopPlanItemSchema = z
  .object({
    id: z.uuid().optional(),
    type: z.enum(deliveryStopType.enumValues),
    locationName: optionalText(200),
    street: optionalText(300),
    city: optionalText(100),
    region: optionalText(100),
    postalCode: optionalText(30),
    country: optionalText(100),
    timeZone: z.string().trim().optional(),
    appointmentStart: z.iso.datetime().nullable().optional(),
    appointmentEnd: z.iso.datetime().nullable().optional(),
    instructions: optionalText(2000),
    /**
     * The customer location the stop was picked from: it must belong to the
     * delivery's customer, and a newly picked one must not be archived.
     */
    customerLocationId: z.uuid().nullable().optional(),
    /**
     * Where a truck counts as arrived; null is the default circle. Absent
     * keeps the stop's own, or copies the newly picked location's.
     */
    arrivalArea: geofenceShapeSchema.nullable().optional(),
  })
  .strict();

export const replaceStopPlanSchema = z.object({
  stops: z.array(stopPlanItemSchema).max(MAX_STOPS_PER_DELIVERY),
});

export class ReplaceStopPlanDto extends createZodDto(replaceStopPlanSchema) {}

export type StopPlanItem = z.infer<typeof stopPlanItemSchema>;
