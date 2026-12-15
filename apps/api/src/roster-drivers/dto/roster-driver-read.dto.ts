import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import { geocodeStatus } from "@/core/database/schemas";

import { rosterDriverAvailabilitySchema } from "./roster-driver-availability.dto";

export const rosterDriverResponseSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  name: z.string(),
  email: z.email(),
  phone: z.string().nullable(),
  truckNumber: z.string().nullable(),
  trailerNumber: z.string().nullable(),
  notes: z.string().nullable(),
  /** Until when the driver is off duty; null when on duty. A past time means on duty again. */
  offDutyUntil: isoDateTimeSchema.nullable(),
  /** Has a Roadvant account under their roster email, so requests reach the app. */
  hasJoined: z.boolean(),
  /** Where the driver is based; null when not saved. */
  homeBase: z
    .object({
      street: z.string().nullable(),
      city: z.string(),
      region: z.string(),
      postalCode: z.string().nullable(),
      country: z.string(),
      geocodeStatus: z.enum(geocodeStatus.enumValues),
      latitude: z.number().nullable(),
      longitude: z.number().nullable(),
    })
    .nullable(),
  archivedAt: isoDateTimeSchema.nullable(),
  availability: rosterDriverAvailabilitySchema,
  createdBy: z.uuid(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export class RosterDriverResponseDto extends createZodDto(
  rosterDriverResponseSchema
) {}

export type RosterDriverResponseInput = z.input<
  typeof rosterDriverResponseSchema
>;
