import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import {
  paginatedResponseSchema,
  paginationMetaSchema,
  paginationSchema,
} from "@/common/schemas/pagination.schema";
import {
  deliveryStatus,
  deliveryStopType,
  driverRequestState,
} from "@/core/database/schemas";

import { checkInSchema } from "../../check-ins/dto/check-in.dto";
import { deliveryActionValues } from "../delivery-action.types";
import {
  carrierPayFields,
  deliveryCarrierSummarySchema,
  deliveryRosterDriverSummarySchema,
  equipmentNumberFields,
} from "./delivery-carrier.dto";
import { nextStopEtaSchema } from "./next-stop-eta.dto";
import { stoppedEnRouteSchema } from "./stopped-en-route.dto";

/**
 * Which deliveries a list view selects. Shared by the paginated list and the
 * live-positions map, which must show the same deliveries for the same URL.
 */
export const deliveryListFiltersSchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(deliveryStatus.enumValues).optional(),
  /**
   * `ongoing`: every load still in hand, a draft included. `unassigned`:
   * open loads without a driver who accepted (drafts and awaiting driver).
   * `today`: open loads whose next stop's window starts today in the
   * organization's time zone. `attention`: open loads matching a Needs
   * attention rule and not snoozed. `snoozed`: those set aside. `closeout`:
   * delivered loads missing proof of delivery or with a charge to review.
   */
  view: z
    .enum([
      "ongoing",
      "unassigned",
      "history",
      "today",
      "attention",
      "snoozed",
      "closeout",
    ])
    .optional(),
  customerId: z.uuid().optional(),
  carrierId: z.uuid().optional(),
  rosterDriverId: z.uuid().optional(),
  /**
   * Only loads run by the organization's own roster drivers, leaving out
   * those a carrier runs: what the Drivers page's map shows.
   */
  ownDriversOnly: z.stringbool().optional(),
  /** Next stop's appointment start on or after this instant. */
  nextStopFrom: z.iso.datetime().optional(),
  /** Next stop's appointment start before this instant. */
  nextStopTo: z.iso.datetime().optional(),
  /**
   * Next stop's appointment starts on this calendar day ("2026-12-04") in
   * the organization's time zone: tomorrow's stops, or any day's.
   */
  nextStopDay: z.iso.date().optional(),
  nextStopType: z.enum(deliveryStopType.enumValues).optional(),
  /** Whether the driver has arrived at the next stop. */
  nextStopArrived: z.stringbool().optional(),
});

export type DeliveryListFilters = z.infer<typeof deliveryListFiltersSchema>;

export const deliveryListQuerySchema = paginationSchema
  .extend(deliveryListFiltersSchema.shape)
  .extend({
    /**
     * `nextAppointment` sorts by the next stop's start, unscheduled last in
     * either direction. `urgency` leads with the loads that need attention,
     * most urgent reason first and the longest overdue first within it, then
     * the rest by their next stop; `sort` does not apply to it.
     */
    sortBy: z
      .enum(["updatedAt", "nextAppointment", "urgency"])
      .default("updatedAt"),
  });

export class DeliveryListQueryDto extends createZodDto(
  deliveryListQuerySchema
) {}

export type DeliveryListQuery = z.infer<typeof deliveryListQuerySchema>;

const laneEndSchema = z
  .object({ city: z.string().nullable(), region: z.string().nullable() })
  .nullable();

export const deliveryListItemSchema = z.object({
  id: z.uuid(),
  loadNumber: z.string(),
  customer: z.object({
    id: z.uuid(),

    name: z.string(),
    archivedAt: isoDateTimeSchema.nullable(),
  }),
  carrier: deliveryCarrierSummarySchema,
  rosterDriver: deliveryRosterDriverSummarySchema,
  /** The customer's rate in US cents; null when not set. */
  rateCents: z.number().int().nonnegative().nullable(),
  ...carrierPayFields,
  ...equipmentNumberFields,
  status: z.enum(deliveryStatus.enumValues),
  currentRequest: z
    .object({
      id: z.uuid(),
      email: z.email(),
      state: z.enum(driverRequestState.enumValues),
      /** A pending request past its expiry; it can no longer be accepted. */
      expired: z.boolean(),
      /**
       * The driver's own name, once the organization has it from them: they
       * accepted this request, or an earlier one of the organization's sent
       * to the same email. Null otherwise.
       */
      driverName: z.string().nullable(),
      /**
       * The name on the organization's roster entry with the request's email,
       * so a request still waiting shows who it went to; null when the email
       * matches nobody on the roster.
       */
      rosterDriverName: z.string().nullable(),
      /**
       * The number to call the driver on: the accepting driver's verified
       * phone, else the one saved for the request's email on the roster or
       * with the load's carrier. Null when none is known.
       */
      driverPhone: z.string().nullable(),
    })
    .nullable(),
  /** First stop's place; null without stops. */
  origin: laneEndSchema,
  /** Last stop's place; null without stops. */
  destination: laneEndSchema,
  stopProgress: z.object({
    total: z.number().int().nonnegative(),
    /** Stops the driver has departed. */
    completed: z.number().int().nonnegative(),
  }),
  nextStop: z
    .object({
      id: z.uuid(),
      type: z.enum(deliveryStopType.enumValues),
      locationName: z.string().nullable(),
      position: z.number().int(),
      appointmentStart: isoDateTimeSchema.nullable(),
      appointmentEnd: isoDateTimeSchema.nullable(),
      timeZone: z.string(),
      arrivedAt: isoDateTimeSchema.nullable(),
      departedAt: isoDateTimeSchema.nullable(),
    })
    .nullable(),
  /**
   * The last stop's window end and arrival, for a closed load's outcome
   * ("delivered 2 h late"); null without stops.
   */
  finalStop: z
    .object({
      appointmentEnd: isoDateTimeSchema.nullable(),
      arrivedAt: isoDateTimeSchema.nullable(),
    })
    .nullable(),
  /** Needs attention rules this delivery matches now; empty when none. */
  attentionReasons: z.array(
    z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("late"), minutesLate: z.number().int() }),
      z.object({
        kind: z.literal("running_late"),
        /** Minutes the ETA falls past the window's end. */
        minutesLate: z.number().int(),
      }),
      z.object({
        kind: z.literal("no_driver"),
        /** Negative once the pickup window has started. */
        minutesUntilPickup: z.number().int(),
      }),
      z.object({ kind: z.literal("request_expired") }),
      z.object({ kind: z.literal("request_declined") }),
      z.object({
        kind: z.literal("no_location"),
        minutesSinceLocation: z.number().int(),
      }),
      /** Completed, but a required stop lacks its BOL photo or receiver name. */
      z.object({ kind: z.literal("missing_proof_of_delivery") }),
      /** Delivered, with a detention or lumper charge waiting for review. */
      z.object({ kind: z.literal("detention_to_review") }),
      /** Open, with driver messages the signed-in user has not read. */
      z.object({ kind: z.literal("unread_messages") }),
      /** The driver tapped arrival while the truck was far from the stop. */
      z.object({ kind: z.literal("arrival_far_from_stop") }),
      /** The truck stayed at a stop that was not next and has no arrival yet. */
      z.object({ kind: z.literal("visited_out_of_order") }),
      /** The truck is inside one of the company's restricted zones now. */
      z.object({ kind: z.literal("inside_restricted_zone") }),
    ])
  ),
  /**
   * Until when the load is set aside in Needs attention; null when it is not
   * snoozed or the time has passed.
   */
  attentionSnoozedUntil: isoDateTimeSchema.nullable(),
  /** The delivery's most recent driver check-in, in any state; null before the first. */
  latestCheckIn: checkInSchema.nullable(),
  /** Present while a tracking session is open. */
  tracking: z
    .object({
      /** Capture time of the session's latest point; null before the first. */
      lastLocationAt: isoDateTimeSchema.nullable(),
      /**
       * Driving distance to the next stop, while routed to its current location
       * from a driver location under 15 minutes old and the stop is not arrived.
       */
      remainingDistanceMeters: z.number().int().nonnegative().nullable(),
      /** Next stop's ETA; null whenever it is unknown or too old to trust. */
      eta: nextStopEtaSchema.nullable(),
      /** The driver seems to have been at the next stop without tapping arrival. */
      progressMayBeStale: z.boolean(),
      /** Minutes the truck has been off the route to the next stop (10 or more); null on route. */
      offRouteMinutes: z.number().int().nonnegative().nullable(),
      /** Stopped away from every stop and zone (20 minutes or more); null otherwise. */
      stoppedEnRoute: stoppedEnRouteSchema.nullable(),
    })
    .nullable(),
  updatedAt: isoDateTimeSchema,
  allowedActions: z
    .array(z.enum(deliveryActionValues))
    .describe(
      "Actions available to the current actor based on permission and delivery state when this response was created."
    ),
});

/**
 * Rows per status for everything the list can reach, so a client can show how
 * many each status view would yield. An exhaustive record rather than a sparse
 * one: a status with no rows reports `0` instead of going missing, which keeps
 * the view row from reflowing as counts arrive.
 */
export const deliveryStatusCountsSchema = z.record(
  z.enum(deliveryStatus.enumValues),
  z.number().int().min(0)
);

export type DeliveryStatusCounts = z.infer<typeof deliveryStatusCountsSchema>;

/**
 * Today's work across the organization, in its time zone: next stops whose
 * window starts today (by type), drivers on site, and next stops already late.
 */
export const deliveryTodayCountsSchema = z.object({
  pickups: z.number().int().min(0),
  drops: z.number().int().min(0),
  onSite: z.number().int().min(0),
  late: z.number().int().min(0),
});

export type DeliveryTodayCounts = z.infer<typeof deliveryTodayCountsSchema>;

export const deliveryListResponseSchema = paginatedResponseSchema(
  deliveryListItemSchema
).extend({
  meta: paginationMetaSchema.extend({
    statusCounts: deliveryStatusCountsSchema,
    today: deliveryTodayCountsSchema,
    /**
     * Open loads matching search, customer and carrier that need attention
     * and are not snoozed.
     */
    attentionCount: z.number().int().min(0),
    /** Loads that would need attention but were set aside for now. */
    snoozedCount: z.number().int().min(0),
    /** Delivered loads still missing proof or with a charge to review. */
    closeOutCount: z.number().int().min(0),
  }),
});

export class DeliveryListResponseDto extends createZodDto(
  deliveryListResponseSchema
) {}

export type DeliveryListResponseInput = z.input<
  typeof deliveryListResponseSchema
>;
