import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import {
  deliveryStatus,
  deliveryStopType,
  driverRequestState,
  milestoneSource,
  trackingEndReason,
} from "@/core/database/schemas";
import { loadDetailsFields } from "@/deliveries/delivery/load-details";

import { driverRouteStopSummarySchema } from "./driver-route-summary.schema";

const driverStopSchema = z.object({
  id: z.uuid(),
  position: z.number().int(),
  type: z.enum(deliveryStopType.enumValues),
  locationName: z.string().nullable(),
  street: z.string().nullable(),
  city: z.string().nullable(),
  region: z.string().nullable(),
  postalCode: z.string().nullable(),
  country: z.string().nullable(),
  timeZone: z.string(),
  appointmentStart: isoDateTimeSchema.nullable(),
  appointmentEnd: isoDateTimeSchema.nullable(),
  instructions: z.string().nullable(),
  /** Geocoded from the address; null until resolved or when it cannot be placed. */
  coordinates: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .nullable(),
  arrivedAt: isoDateTimeSchema.nullable(),
  departedAt: isoDateTimeSchema.nullable(),
  /** Who recorded each time; `detected` came from the truck's location. Null for older times. */
  arrivalSource: z.enum(milestoneSource.enumValues).nullable(),
  departureSource: z.enum(milestoneSource.enumValues).nullable(),
});

/** The assignment's latest tracking session; the same contract on lists and detail. */
const driverTrackingSummarySchema = z
  .object({
    sessionId: z.uuid(),
    startedAt: isoDateTimeSchema,
    endedAt: isoDateTimeSchema.nullable(),
    endReason: z.enum(trackingEndReason.enumValues).nullable(),
  })
  .nullable();

export const driverDetailResponseSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  state: z.enum(driverRequestState.enumValues),
  startedAt: isoDateTimeSchema.nullable(),
  delivery: z.object({
    id: z.uuid(),
    loadNumber: z.string(),
    status: z.enum(deliveryStatus.enumValues),
  }),
  /** The broker organization that owns the delivery. */
  brokerName: z.string(),
  /** The trucking company the broker hired for the load; null without one. */
  carrierName: z.string().nullable(),
  /**
   * Offered pay in US cents: the carrier's rate on a load with a carrier,
   * otherwise the load's rate; null when the broker set none.
   */
  rateCents: z.number().int().nonnegative().nullable(),
  truckNumber: z.string().nullable(),
  trailerNumber: z.string().nullable(),
  /** When a pending offer lapses; null never expires. */
  expiresAt: isoDateTimeSchema.nullable(),
  /** Routed driving distance through the current stops; null when unknown. */
  drivingDistanceMeters: z.number().int().nonnegative().nullable(),
  /** Rate over driving distance in US cents; null when either is unknown. */
  ratePerMileCents: z.number().int().nonnegative().nullable(),
  ...loadDetailsFields,
  stops: z.array(driverStopSchema),
  tracking: driverTrackingSummarySchema,
});

export const driverListItemSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  state: z.enum(driverRequestState.enumValues),
  startedAt: isoDateTimeSchema.nullable(),
  deliveryId: z.uuid(),
  loadNumber: z.string(),
  deliveryStatus: z.enum(deliveryStatus.enumValues),
  /** When the delivery was completed; null until then. History is ordered by it. */
  completedAt: isoDateTimeSchema.nullable(),
  brokerName: z.string(),
  carrierName: z.string().nullable(),
  /** The carrier's rate on a load with a carrier, otherwise the load's rate. */
  rateCents: z.number().int().nonnegative().nullable(),
  truckNumber: z.string().nullable(),
  trailerNumber: z.string().nullable(),
  /** When the broker sent the request; with `expiresAt`, the offer's lifetime. */
  sentAt: isoDateTimeSchema,
  expiresAt: isoDateTimeSchema.nullable(),
  drivingDistanceMeters: z.number().int().nonnegative().nullable(),
  ratePerMileCents: z.number().int().nonnegative().nullable(),
  ...loadDetailsFields,
  /** True for a pending request the driver has not opened yet. */
  isUnseen: z.boolean(),
  /** Straight-line distance from the driver to the first pickup; only in the `near_me` view. */
  pickupDistanceMeters: z.number().int().nonnegative().nullable(),
  pickup: driverRouteStopSummarySchema.nullable(),
  dropoff: driverRouteStopSummarySchema.nullable(),
  stopProgress: z.object({
    total: z.number().int().nonnegative(),
    departed: z.number().int().nonnegative(),
    /** The first stop in plan order not yet departed; null when all are. */
    next: driverRouteStopSummarySchema
      .extend({
        number: z.number().int().positive(),
        type: z.enum(deliveryStopType.enumValues),
        arrivedAt: isoDateTimeSchema.nullable(),
      })
      .nullable(),
  }),
  tracking: driverTrackingSummarySchema,
});
