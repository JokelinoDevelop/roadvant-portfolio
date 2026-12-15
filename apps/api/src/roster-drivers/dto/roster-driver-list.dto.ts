import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import {
  paginatedResponseSchema,
  paginationSchema,
} from "@/common/schemas/pagination.schema";

import {
  ROSTER_DRIVER_AVAILABILITIES,
  rosterDriverAvailabilitySchema,
} from "./roster-driver-availability.dto";

export const ROSTER_DRIVER_SORT_FIELDS = [
  "name",
  "completedLoads",
  "onTimePercent",
] as const;

export const rosterDriverListQuerySchema = paginationSchema.extend({
  /** Matches name, email, phone, truck or trailer number. */
  search: z.string().trim().max(100).optional(),
  /** Omit for every availability. */
  availability: z.enum(ROSTER_DRIVER_AVAILABILITIES).optional(),
  /** The archived roster instead of the current one. */
  archived: z.stringbool().default(false),
  /**
   * `onTimePercent` puts drivers with no measured stop last in either
   * direction; ties fall back to the name.
   */
  sortBy: z.enum(ROSTER_DRIVER_SORT_FIELDS).default("name"),
});

export class RosterDriverListQueryDto extends createZodDto(
  rosterDriverListQuerySchema
) {}

export type RosterDriverListQuery = z.infer<typeof rosterDriverListQuerySchema>;

const rosterDriverListResponseSchema = paginatedResponseSchema(
  z.object({
    id: z.uuid(),
    name: z.string(),
    email: z.email(),
    phone: z.string().nullable(),
    truckNumber: z.string().nullable(),
    trailerNumber: z.string().nullable(),
    /** Until when the driver is off duty; null when on duty. A past time means on duty again. */
    offDutyUntil: isoDateTimeSchema.nullable(),
    /** Has a Roadvant account under their roster email, so requests reach the app. */
    hasJoined: z.boolean(),
    /** The town the driver is based in, for the list; null when not saved. */
    homeBase: z.object({ city: z.string(), region: z.string() }).nullable(),
    /** Loads the driver completed, all time, among customers the viewer sees. */
    completedLoads: z.number().int().nonnegative(),
    /**
     * On-time share of those loads' stops, pickups and drop-offs together;
     * null until one has an arrival against an appointment end.
     */
    onTimePercent: z.number().nullable(),
    archivedAt: isoDateTimeSchema.nullable(),
    availability: rosterDriverAvailabilitySchema,
    updatedAt: isoDateTimeSchema,
  })
);

export class RosterDriverListResponseDto extends createZodDto(
  rosterDriverListResponseSchema
) {}

export type RosterDriverListResponseInput = z.input<
  typeof rosterDriverListResponseSchema
>;
