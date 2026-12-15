import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

import { DeliveryStatus, DeliveryStopType } from "../../delivery.enums";

const coarseCoordinatesShape = {
  latitude: z.number(),
  longitude: z.number(),
};

/**
 * The complete public contract. Strict objects, so a field added to the
 * mapper without being added here fails serialization instead of leaking.
 */
export const publicTrackingSchema = z.strictObject({
  organizationName: z.string(),
  /** The shipper's own reference for the load, when one was recorded. */
  reference: z.string().nullable(),
  status: z.enum(Object.values(DeliveryStatus)),
  /** When this snapshot was taken; ages are relative to it. */
  generatedAt: isoDateTimeSchema,
  stops: z.array(
    z.strictObject({
      type: z.enum(Object.values(DeliveryStopType)),
      city: z.string().nullable(),
      region: z.string().nullable(),
      timeZone: z.string(),
      appointmentStart: isoDateTimeSchema.nullable(),
      appointmentEnd: isoDateTimeSchema.nullable(),
      arrivedAt: isoDateTimeSchema.nullable(),
      departedAt: isoDateTimeSchema.nullable(),
    })
  ),
  /** Latest position rounded to about a kilometre; only while active. */
  position: z
    .strictObject({
      ...coarseCoordinatesShape,
      ageSeconds: z.number().int().nonnegative(),
    })
    .nullable(),
  /** Straight segments through the stops, rounded like the position. */
  routeLine: z.array(z.strictObject(coarseCoordinatesShape)),
  /**
   * When the truck is expected at its next stop, while the load is active:
   * the live estimate, else the time the customer was last told if that is
   * still ahead. Null when nobody knows.
   */
  etaAt: isoDateTimeSchema.nullable(),
  /** Who the organization asks customers to call or write about a shipment. */
  contact: z.strictObject({
    phone: z.string().nullable(),
    email: z.string().nullable(),
  }),
});

export class PublicTrackingResponseDto extends createZodDto(
  publicTrackingSchema
) {}

export type PublicTrackingResponse = z.input<typeof publicTrackingSchema>;
