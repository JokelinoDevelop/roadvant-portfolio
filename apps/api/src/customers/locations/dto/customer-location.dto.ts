import { geofenceShapeSchema } from "@roadvant/shared/geofence";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import { ianaTimeZoneSchema } from "@/common/schemas/time-zone.schema";
import { geocodeStatus } from "@/core/database/schemas";

import { optionalText, requiredText } from "../../dto/customer-fields";

/** Field limits match a stop's, so a location always fits the stop it fills. */
export const createCustomerLocationSchema = z.strictObject({
  name: requiredText(200),
  street: requiredText(300),
  city: requiredText(100),
  region: optionalText(100),
  postalCode: optionalText(30),
  country: requiredText(100),
  timeZone: ianaTimeZoneSchema,
  receivingHours: optionalText(500),
  dockNotes: optionalText(2000),
  defaultInstructions: optionalText(2000),
  /** Where a truck counts as arrived; null or absent uses the default circle. */
  arrivalArea: geofenceShapeSchema.nullable().optional(),
});

export class CreateCustomerLocationDto extends createZodDto(
  createCustomerLocationSchema
) {}

export type CreateCustomerLocationInput = z.infer<
  typeof createCustomerLocationSchema
>;

export const updateCustomerLocationSchema = z
  .strictObject({
    name: requiredText(200).optional(),
    street: requiredText(300).optional(),
    city: requiredText(100).optional(),
    region: optionalText(100),
    postalCode: optionalText(30),
    country: requiredText(100).optional(),
    timeZone: ianaTimeZoneSchema.optional(),
    receivingHours: optionalText(500),
    dockNotes: optionalText(2000),
    defaultInstructions: optionalText(2000),
    /** Null resets it to the default circle. */
    arrivalArea: geofenceShapeSchema.nullable().optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    "At least one location field must be provided"
  );

export class UpdateCustomerLocationDto extends createZodDto(
  updateCustomerLocationSchema
) {}

export type UpdateCustomerLocationInput = z.infer<
  typeof updateCustomerLocationSchema
>;

export const customerLocationListQuerySchema = z.object({
  /** Include archived locations after the current ones. */
  includeArchived: z.stringbool().default(false),
});

export class CustomerLocationListQueryDto extends createZodDto(
  customerLocationListQuerySchema
) {}

const waitTimeSchema = z.object({
  visitCount: z.number().int().nonnegative(),
  typicalMinutes: z.number().int().nonnegative(),
});

const customerLocationSchema = z.object({
  id: z.uuid(),
  customerId: z.uuid(),
  name: z.string(),
  street: z.string(),
  city: z.string(),
  region: z.string().nullable(),
  postalCode: z.string().nullable(),
  country: z.string(),
  timeZone: z.string(),
  /** Geocoded from the address; null until resolved or when it cannot be placed. */
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  geocodeStatus: z.enum(geocodeStatus.enumValues),
  receivingHours: z.string().nullable(),
  dockNotes: z.string().nullable(),
  /** Copied into a stop's instructions when the location is picked. */
  defaultInstructions: z.string().nullable(),
  /** Where a truck counts as arrived; null means the default circle. Copied to stops picked from it. */
  arrivalArea: geofenceShapeSchema.nullable(),
  /**
   * How long trucks usually stay, per stop type: the median of the latest
   * stays and how many stays were counted; null before the first stay.
   */
  waitTimes: z.object({
    pickup: waitTimeSchema.nullable(),
    dropoff: waitTimeSchema.nullable(),
  }),
  /** Booked loads (not drafts, not cancelled) with a stop here. */
  useCount: z.number().int().nonnegative(),
  archivedAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export class CustomerLocationResponseDto extends createZodDto(
  customerLocationSchema
) {}

export type CustomerLocationResponseInput = z.input<
  typeof customerLocationSchema
>;

const customerLocationListResponseSchema = z.object({
  data: z.array(customerLocationSchema),
});

export class CustomerLocationListResponseDto extends createZodDto(
  customerLocationListResponseSchema
) {}

export type CustomerLocationListResponseInput = z.input<
  typeof customerLocationListResponseSchema
>;
