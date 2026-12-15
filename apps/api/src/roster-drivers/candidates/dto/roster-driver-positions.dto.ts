import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

import { rosterDriverAvailabilitySchema } from "../../dto/roster-driver-availability.dto";

/**
 * How a driver's place on the map is known:
 * - `live`: their truck's last tracked position on the load they run.
 * - `last_drop`: the final stop of the load they completed most recently.
 * - `home_base`: where they are based.
 */
export const DRIVER_POSITION_KINDS = [
  "live",
  "last_drop",
  "home_base",
] as const;

const rosterDriverPositionsResponseSchema = z.object({
  /** Every current roster driver, by name. */
  data: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      truckNumber: z.string().nullable(),
      availability: rosterDriverAvailabilitySchema,
      /**
       * Where the driver is, as far as it is known; null for a driver on a
       * load whose truck is not reporting, or one with no recent drop and
       * no home base.
       */
      position: z
        .object({
          kind: z.enum(DRIVER_POSITION_KINDS),
          latitude: z.number(),
          longitude: z.number(),
          /** The place's town; null for a live position. */
          city: z.string().nullable(),
          region: z.string().nullable(),
          /** When they were there; null for a home base. */
          at: isoDateTimeSchema.nullable(),
        })
        .nullable(),
      /**
       * Where the load they run ends; null unless they are on a load the
       * viewer may see whose final stop has a place.
       */
      headingTo: z
        .object({ city: z.string().nullable(), region: z.string().nullable() })
        .nullable(),
    })
  ),
});

export class RosterDriverPositionsResponseDto extends createZodDto(
  rosterDriverPositionsResponseSchema
) {}

export type RosterDriverPositionsResponseInput = z.input<
  typeof rosterDriverPositionsResponseSchema
>;

export type RosterDriverPosition = NonNullable<
  RosterDriverPositionsResponseInput["data"][number]["position"]
>;
