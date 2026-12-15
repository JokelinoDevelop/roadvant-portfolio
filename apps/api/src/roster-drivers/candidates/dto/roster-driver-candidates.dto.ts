import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

import { rosterDriverAvailabilitySchema } from "../../dto/roster-driver-availability.dto";
import { DRIVER_ORIGIN_KINDS } from "../../roster-driver-origin.sql";
import { CANDIDATE_FEASIBILITIES } from "../candidate-ranking";

/**
 * The pickup to rank for: a saved load's first pickup (`deliveryId`), or a
 * point and optional window for a load still being composed.
 */
export const rosterDriverCandidatesQuerySchema = z
  .object({
    deliveryId: z.uuid().optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    windowStart: z.iso.datetime().optional(),
    windowEnd: z.iso.datetime().optional(),
  })
  .superRefine((query, ctx) => {
    const hasPoint =
      query.latitude !== undefined && query.longitude !== undefined;

    const hasPartialPoint =
      (query.latitude === undefined) !== (query.longitude === undefined);

    if (hasPartialPoint) {
      ctx.addIssue({
        code: "custom",
        path: ["longitude"],
        message: "Give both latitude and longitude",
      });
    }

    if ((query.deliveryId !== undefined) === hasPoint) {
      ctx.addIssue({
        code: "custom",
        path: ["deliveryId"],
        message: "Give either a delivery or the pickup's coordinates",
      });
    }

    const hasWindow =
      query.windowStart !== undefined || query.windowEnd !== undefined;

    if (hasWindow && !hasPoint) {
      ctx.addIssue({
        code: "custom",
        path: ["windowStart"],
        message: "A window goes with the pickup's coordinates",
      });
    }

    if (
      query.windowStart !== undefined &&
      query.windowEnd !== undefined &&
      Date.parse(query.windowEnd) <= Date.parse(query.windowStart)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["windowEnd"],
        message: "The window must end after it starts",
      });
    }
  });

export class RosterDriverCandidatesQueryDto extends createZodDto(
  rosterDriverCandidatesQuerySchema
) {}

export type RosterDriverCandidatesQuery = z.infer<
  typeof rosterDriverCandidatesQuerySchema
>;

const coordinatesSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
});

const candidateSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  truckNumber: z.string().nullable(),
  trailerNumber: z.string().nullable(),
  /** Until when the driver is off duty; null when on duty. A past time means on duty again. */
  offDutyUntil: isoDateTimeSchema.nullable(),
  /** Has a Roadvant account under their roster email, so requests reach the app. */
  hasJoined: z.boolean(),
  availability: rosterDriverAvailabilitySchema,
  /** Where the driver is ranked from; unknown leaves the place empty. */
  origin: z.object({
    kind: z.enum(DRIVER_ORIGIN_KINDS),
    city: z.string().nullable(),
    region: z.string().nullable(),
    /** When they were, or are expected to be, there; null for a home base. */
    at: isoDateTimeSchema.nullable(),
    coordinates: coordinatesSchema.nullable(),
  }),
  /** Live position while on a load and tracking; for the map only. */
  livePosition: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
      at: isoDateTimeSchema,
    })
    .nullable(),
  /** Straight-line distance from the origin to the pickup. */
  distanceMeters: z.number().int().nonnegative().nullable(),
  driveSeconds: z.number().int().nonnegative().nullable(),
  /** `routed` by the routing provider, or `estimated` from the distance. */
  driveSource: z.enum(["routed", "estimated"]).nullable(),
  /** Approximate time the driver is free: now unless on a load. */
  availableAt: isoDateTimeSchema.nullable(),
  feasibility: z.enum(CANDIDATE_FEASIBILITIES),
});

const rosterDriverCandidatesResponseSchema = z.object({
  /** The pickup ranked for; null when it is not located yet (nothing is ranked). */
  pickup: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
      windowStart: isoDateTimeSchema.nullable(),
      windowEnd: isoDateTimeSchema.nullable(),
    })
    .nullable(),
  /** Every current roster driver, best first. */
  data: z.array(candidateSchema),
});

export class RosterDriverCandidatesResponseDto extends createZodDto(
  rosterDriverCandidatesResponseSchema
) {}

export type RosterDriverCandidatesResponseInput = z.input<
  typeof rosterDriverCandidatesResponseSchema
>;

export type RosterDriverCandidate = z.input<typeof candidateSchema>;
