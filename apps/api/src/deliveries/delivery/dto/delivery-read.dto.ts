import { geofenceShapeSchema } from "@roadvant/shared/geofence";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import {
  deliveryStatus,
  deliveryStopType,
  driverRequestState,
  milestoneSource,
  requestEmailDispatchStatus,
} from "@/core/database/schemas";

import { checkInSchema } from "../../check-ins/dto/check-in.dto";
import { deliveryActionValues } from "../delivery-action.types";
import { loadDetailsFields } from "../load-details";
import {
  carrierPayFields,
  deliveryCarrierSummarySchema,
  deliveryRosterDriverSummarySchema,
  equipmentNumberFields,
} from "./delivery-carrier.dto";
import { nextStopEtaSchema } from "./next-stop-eta.dto";
import { stoppedEnRouteSchema } from "./stopped-en-route.dto";

export const deliveryStopReadSchema = z.object({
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
  /** The customer location the stop was planned from; its address is the stop's own copy. */
  customerLocationId: z.uuid().nullable(),
  /** Geocoded from the address; null until resolved or when it cannot be placed. */
  coordinates: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    })
    .nullable(),
  /** Where a truck counts as arrived; null means the default circle. */
  arrivalArea: geofenceShapeSchema.nullable(),
  arrivedAt: isoDateTimeSchema.nullable(),
  departedAt: isoDateTimeSchema.nullable(),
  /** Who recorded each time; `detected` came from the truck's location. Null for older times. */
  arrivalSource: z.enum(milestoneSource.enumValues).nullable(),
  departureSource: z.enum(milestoneSource.enumValues).nullable(),
  /** When the driver tapped arrival far from the stop; null when none or dismissed. */
  arrivalFarFromStopAt: isoDateTimeSchema.nullable(),
  /** When the truck stayed here while another stop was next; null when none or dismissed. */
  visitedOutOfOrderAt: isoDateTimeSchema.nullable(),
  /**
   * Driving distance from the previous stop in metres. Null for the first
   * stop and until the route is computed for the current stops.
   */
  legDistanceMeters: z.number().int().nonnegative().nullable(),
});

export const deliveryDetailResponseSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  loadNumber: z.string(),
  customer: z.object({
    id: z.uuid(),

    name: z.string(),
    archivedAt: isoDateTimeSchema.nullable(),
  }),
  customerReference: z.string().nullable(),
  carrierReference: z.string().nullable(),
  notes: z.string().nullable(),
  /** The customer's rate in US cents; null when not set. */
  rateCents: z.number().int().nonnegative().nullable(),
  carrier: deliveryCarrierSummarySchema,
  rosterDriver: deliveryRosterDriverSummarySchema,
  ...carrierPayFields,
  ...equipmentNumberFields,
  ...loadDetailsFields,
  status: z.enum(deliveryStatus.enumValues),
  createdAt: isoDateTimeSchema,
  /** Who created the load, by their current name; null once that account is deleted. */
  createdBy: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  updatedAt: isoDateTimeSchema,
  stops: z.array(deliveryStopReadSchema),
  currentRequest: z
    .object({
      id: z.uuid(),
      email: z.email(),
      state: z.enum(driverRequestState.enumValues),
      emailStatus: z.enum(requestEmailDispatchStatus.enumValues).nullable(),
      expiresAt: isoDateTimeSchema.nullable(),
      /** A pending request past its expiry; it can no longer be accepted. */
      expired: z.boolean(),
      /**
       * A dispatcher put one of the organization's own drivers on the load:
       * accepted from the start, with nothing for the driver to accept.
       */
      assigned: z.boolean(),
      /** The accepting driver's name. Null until the request is accepted. */
      driverName: z.string().nullable(),
      /** The accepting driver's profile picture URL. Null until accepted, or without one. */
      driverImage: z.string().nullable(),
      /**
       * The number to call the driver on: the accepting driver's verified
       * phone (E.164), else the one saved for the request's email on the
       * roster or with the load's carrier. Null when none is known.
       */
      driverPhone: z.string().nullable(),
    })
    .nullable(),
  nextStop: deliveryStopReadSchema.nullable(),
  /**
   * The routing provider's drive time through the current stops in plan
   * order, without traffic; null until the route is computed for them.
   */
  drivingDurationSeconds: z.number().int().nonnegative().nullable(),
  /**
   * Driving distance from the driver's location to the next stop, while a
   * tracking session is open, the route describes the stop's current
   * location, the stop is not arrived and the location is under 15 minutes old.
   */
  remainingDistanceMeters: z.number().int().nonnegative().nullable(),
  /** Drive time to the next stop, under the same conditions as `remainingDistanceMeters`. */
  remainingDurationSeconds: z.number().int().nonnegative().nullable(),
  /** The next stop's ETA; null whenever it is unknown or too old to trust. */
  eta: nextStopEtaSchema.nullable(),
  /** The driver seems to have been at the next stop without tapping arrival. */
  progressMayBeStale: z.boolean(),
  /** Minutes the truck has been off the route to the next stop (10 or more); null on route. */
  offRouteMinutes: z.number().int().nonnegative().nullable(),
  /** The delivery's most recent driver check-in, in any state; null before the first. */
  latestCheckIn: checkInSchema.nullable(),
  /** Stopped away from every stop and zone (20 minutes or more); null otherwise. */
  stoppedEnRoute: stoppedEnRouteSchema.nullable(),
  /**
   * The latest delay notice emailed to the customer: when, about which stop
   * (null once it left the plan), the estimate given and the addresses the
   * mail server accepted. Null before the first.
   */
  lastCustomerNotice: z
    .object({
      sentAt: isoDateTimeSchema,
      stopId: z.uuid().nullable(),
      etaAt: isoDateTimeSchema,
      recipients: z.array(z.email()),
    })
    .nullable(),
  allowedActions: z
    .array(z.enum(deliveryActionValues))
    .describe(
      "Actions available to the current actor based on permission and delivery state when this response was created."
    ),
});

export class DeliveryDetailResponseDto extends createZodDto(
  deliveryDetailResponseSchema
) {}

export type DeliveryDetailResponseInput = z.input<
  typeof deliveryDetailResponseSchema
>;
