import {
  ACCESSORIAL_KINDS,
  ACCESSORIAL_PARTIES,
} from "@roadvant/shared/accessorials";
import {
  CHECK_IN_ANSWERS,
  CHECK_IN_TRIGGERS,
} from "@roadvant/shared/check-ins";
import { DELIVERY_DOCUMENT_KINDS } from "@roadvant/shared/delivery-documents";
import { z } from "zod";

import {
  DeliveryActivityKind,
  DriverRequestAction as DriverRequestActionValue,
  DriverRequestState,
  RequestEmailDispatchStatus,
  StopMilestoneType,
} from "../delivery.enums";

export const cancellationEmailActivitySchema = z.strictObject({
  kind: z.literal("cancellation_email"),
  requestId: z.uuid(),
  status: z.enum(["sent", "failed", "unavailable"]),
  failureSummary: z.string().nullable(),
});

export const trackingActivitySchema = z
  .object({
    kind: z.literal("tracking"),
    requestId: z.uuid(),
    sessionId: z.uuid(),
    action: z.enum(["started", "ended"]),
    reason: z.string().nullable(),
  })
  .strict();

export const driverProgressActivitySchema = z
  .object({
    kind: z.literal("driver_progress"),
    requestId: z.uuid(),
    action: z.enum(["completed", "cancelled"]),
  })
  .strict();

/**
 * A driver check-in: requested (by the scan or a dispatcher, the actor),
 * answered by the driver, or expired without a reply.
 */
export const checkInActivitySchema = z.strictObject({
  kind: z.literal("check_in"),
  checkInId: z.uuid(),
  action: z.enum(["requested", "answered", "expired"]),
  trigger: z.enum(CHECK_IN_TRIGGERS),
  answer: z.enum(CHECK_IN_ANSWERS).nullable(),
  delayMinutes: z.number().int().nullable(),
});

export const trackingLinkActivitySchema = z.strictObject({
  kind: z.literal("tracking_link"),
  linkId: z.uuid(),
  label: z.string().nullable(),
  /** The address the link was emailed to; null for other actions. */
  email: z.email().nullable(),
  action: z.enum(["created", "emailed", "revoked"]),
});

/**
 * A dispatcher emailed the customer that the load runs late: the stop, the
 * estimate given and who received it (only addresses the server accepted).
 */
export const customerNoticeActivitySchema = z.strictObject({
  kind: z.literal("customer_notice"),
  noticeId: z.uuid(),
  stopId: z.uuid(),
  stopLabel: z.string(),
  etaAt: z.iso.datetime(),
  minutesAfterWindow: z.number().int().nullable(),
  recipients: z.array(z.email()).min(1),
});

/**
 * A detention or lumper charge changed. `calculated`/`recalculated`/`removed`
 * are automatic (from stop taps), `reported` is the driver's lumper receipt,
 * the rest are broker decisions. Amounts are the charge after the change.
 */
export const accessorialActivitySchema = z.strictObject({
  kind: z.literal("accessorial"),
  accessorialId: z.uuid(),
  accessorialKind: z.enum(ACCESSORIAL_KINDS),
  /** Absent on events written before carrier detention existed: receivable. */
  party: z.enum(ACCESSORIAL_PARTIES).optional(),
  action: z.enum([
    "calculated",
    "recalculated",
    "removed",
    "reported",
    "approved",
    "waived",
    "adjusted",
    "billed",
    "paid",
  ]),
  stopId: z.uuid(),
  stopLabel: z.string(),
  minutes: z.number().int().nullable(),
  amountCents: z.number().int(),
  currency: z.string(),
  note: z.string().nullable(),
});

export const documentActivitySchema = z.strictObject({
  kind: z.literal("document"),
  documentId: z.uuid(),
  /** The name when the action happened; later renames do not rewrite it. */
  displayName: z.string(),
  documentKind: z.enum(DELIVERY_DOCUMENT_KINDS),
  action: z.enum(["uploaded", "deleted"]),
});

export const duplicatedActivitySchema = z.strictObject({
  kind: z.literal("duplicated"),
  sourceDeliveryId: z.uuid(),
  /** The source's load number when it was copied. */
  sourceLoadNumber: z.string(),
});

/** The hired carrier was assigned, replaced or removed; names as they were then. */
export const carrierActivitySchema = z.strictObject({
  kind: z.literal("carrier"),
  carrierId: z.uuid().nullable(),
  carrierName: z.string().nullable(),
  previousCarrierId: z.uuid().nullable(),
  previousCarrierName: z.string().nullable(),
});

/** What the broker pays the carrier changed. Hidden from actors who cannot read rates. */
export const carrierRateActivitySchema = z.strictObject({
  kind: z.literal("carrier_rate"),
  rateCents: z.number().int().nullable(),
  previousRateCents: z.number().int().nullable(),
});

/** Truck or trailer numbers changed, by the broker or the assigned driver. */
export const equipmentNumbersActivitySchema = z.strictObject({
  kind: z.literal("equipment_numbers"),
  truckNumber: z.string().nullable(),
  trailerNumber: z.string().nullable(),
  previousTruckNumber: z.string().nullable(),
  previousTrailerNumber: z.string().nullable(),
  changedBy: z.enum(["broker", "driver"]),
});

/**
 * The geofence engine saw the truck stay at a stop (a confirmed visit),
 * timed by capture. A fact only; arrival and departure are milestones.
 */
export const stopVisitActivitySchema = z.strictObject({
  kind: z.literal("stop_visit"),
  visitId: z.uuid(),
  stopId: z.uuid(),
  stopLabel: z.string(),
  enteredAt: z.iso.datetime(),
});

export const activityDetailsSchema = z.discriminatedUnion("kind", [
  stopVisitActivitySchema,
  carrierActivitySchema,
  carrierRateActivitySchema,
  equipmentNumbersActivitySchema,
  accessorialActivitySchema,
  trackingLinkActivitySchema,
  customerNoticeActivitySchema,
  documentActivitySchema,
  duplicatedActivitySchema,
  cancellationEmailActivitySchema,
  trackingActivitySchema,
  driverProgressActivitySchema,
  checkInActivitySchema,
  z
    .object({
      kind: z.literal(DeliveryActivityKind.DriverRequest),
      requestId: z.uuid(),
      email: z.email(),
      action: z.enum([
        DriverRequestActionValue.Sent,
        DriverRequestActionValue.Assigned,
        DriverRequestState.Accepted,
        DriverRequestState.Declined,
        DriverRequestState.Revoked,
      ]),
    })
    .strict(),
  z
    .object({
      kind: z.literal(DeliveryActivityKind.EmailDispatch),
      requestId: z.uuid(),
      status: z.enum([
        RequestEmailDispatchStatus.Queued,
        RequestEmailDispatchStatus.Sent,
        RequestEmailDispatchStatus.Failed,
        RequestEmailDispatchStatus.Suppressed,
      ]),
      failureSummary: z.string().nullable(),
    })
    .strict(),
  z
    .object({
      kind: z.literal(DeliveryActivityKind.Milestone),
      stopId: z.uuid(),
      stopLabel: z.string(),
      milestone: z.enum([
        StopMilestoneType.Arrival,
        StopMilestoneType.Departure,
      ]),
      oldValue: z.iso.datetime().nullable(),
      newValue: z.iso.datetime().nullable(),
      /** Absent on entries written before sources were recorded. */
      source: z.enum(["driver", "broker", "detected"]).optional(),
    })
    .strict(),
]);

export type ActivityDetails = z.infer<typeof activityDetailsSchema>;

export type DriverRequestAction = Extract<
  ActivityDetails,
  { kind: typeof DeliveryActivityKind.DriverRequest }
>["action"];

export type EmailDispatchStatus = Extract<
  ActivityDetails,
  { kind: typeof DeliveryActivityKind.EmailDispatch }
>["status"];
