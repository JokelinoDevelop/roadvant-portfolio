import { geofenceShapeSchema } from "@roadvant/shared/geofence";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { deliveryStopType } from "@/core/database/schemas";

import { StopMoveDirection } from "../../delivery.enums";
import { optionalText } from "./stop-plan.dto";

/** A new stop: appended on its own, or planned while creating a delivery. */
export const createStopSchema = z
  .object({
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

export const updateStopSchema = createStopSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one stop field to update",
  });

export const moveStopSchema = z
  .object({
    direction: z.enum([StopMoveDirection.Up, StopMoveDirection.Down]),
  })
  .strict();

export class CreateStopDto extends createZodDto(createStopSchema) {}

export class UpdateStopDto extends createZodDto(updateStopSchema) {}

export class MoveStopDto extends createZodDto(moveStopSchema) {}

export type CreateStop = z.infer<typeof createStopSchema>;

export type UpdateStop = z.infer<typeof updateStopSchema>;

export type MoveStop = z.infer<typeof moveStopSchema>;
