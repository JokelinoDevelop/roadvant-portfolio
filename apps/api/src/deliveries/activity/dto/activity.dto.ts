import {
  ACCESSORIAL_KINDS,
  ACCESSORIAL_PARTIES,
} from "@roadvant/shared/accessorials";
import {
  CHECK_IN_ANSWERS,
  CHECK_IN_TRIGGERS,
} from "@roadvant/shared/check-ins";
import { DELIVERY_DOCUMENT_KINDS } from "@roadvant/shared/delivery-documents";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import {
  paginatedResponseSchema,
  paginationSchema,
} from "@/common/schemas/pagination.schema";

import {
  DeliveryActivityKind,
  DriverRequestAction as DriverRequestActionValue,
  DriverRequestState,
  StopMilestoneType,
} from "../../delivery.enums";

export const activityQuerySchema = paginationSchema;

export class ActivityQueryDto extends createZodDto(activityQuerySchema) {}

export type ActivityQuery = z.infer<typeof activityQuerySchema>;

/**
 * One timeline event. Every variant carries who acted: `actorId`, and
 * `actorName` (their current name; null for the system or a deleted account).
 */
export const activityEventSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal("stop_visit"),
    visitId: z.uuid(),
    stopId: z.uuid(),
    stopLabel: z.string(),
    enteredAt: z.iso.datetime(),
  }),
  z.strictObject({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal("carrier"),
    carrierId: z.uuid().nullable(),
    carrierName: z.string().nullable(),
    previousCarrierId: z.uuid().nullable(),
    previousCarrierName: z.string().nullable(),
  }),
  z.strictObject({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal("carrier_rate"),
    rateCents: z.number().int().nullable(),
    previousRateCents: z.number().int().nullable(),
  }),
  z.strictObject({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal("equipment_numbers"),
    truckNumber: z.string().nullable(),
    trailerNumber: z.string().nullable(),
    previousTruckNumber: z.string().nullable(),
    previousTrailerNumber: z.string().nullable(),
    changedBy: z.enum(["broker", "driver"]),
  }),
  z.strictObject({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal("accessorial"),
    accessorialId: z.uuid(),
    accessorialKind: z.enum(ACCESSORIAL_KINDS),
    /** Events written before carrier detention carry no party: receivable. */
    party: z.enum(ACCESSORIAL_PARTIES).default("receivable"),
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
  }),
  z.strictObject({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal("document"),
    documentId: z.uuid(),
    displayName: z.string(),
    documentKind: z.enum(DELIVERY_DOCUMENT_KINDS),
    action: z.enum(["uploaded", "deleted"]),
  }),
  z.strictObject({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal("duplicated"),
    sourceDeliveryId: z.uuid(),
    sourceLoadNumber: z.string(),
  }),
  z.strictObject({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal("customer_notice"),
    noticeId: z.uuid(),
    stopId: z.uuid(),
    stopLabel: z.string(),
    etaAt: z.iso.datetime(),
    minutesAfterWindow: z.number().int().nullable(),
    recipients: z.array(z.email()),
  }),
  z.strictObject({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal("tracking_link"),
    linkId: z.uuid(),
    label: z.string().nullable(),
    email: z.email().nullable(),
    action: z.enum(["created", "emailed", "revoked"]),
  }),
  z.strictObject({
    kind: z.literal("cancellation_email"),
    requestId: z.uuid(),
    status: z.enum(["sent", "failed", "unavailable"]),
    failureSummary: z.string().nullable(),
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
  }),
  z.strictObject({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal("tracking"),
    requestId: z.uuid(),
    sessionId: z.uuid(),
    action: z.enum(["started", "ended"]),
    reason: z.string().nullable(),
  }),
  z.strictObject({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal("driver_progress"),
    requestId: z.uuid(),
    action: z.enum(["completed", "cancelled"]),
  }),
  z.strictObject({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal("check_in"),
    checkInId: z.uuid(),
    action: z.enum(["requested", "answered", "expired"]),
    trigger: z.enum(CHECK_IN_TRIGGERS),
    answer: z.enum(CHECK_IN_ANSWERS).nullable(),
    delayMinutes: z.number().int().nullable(),
  }),
  z.object({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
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
  }),
  z.object({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal(DeliveryActivityKind.EmailDispatch),
    requestId: z.uuid(),
    status: z.string(),
    failureSummary: z.string().nullable(),
  }),
  z.object({
    id: z.string().min(1),
    occurredAt: isoDateTimeSchema,
    actorId: z.uuid().nullable(),
    actorName: z.string().nullable(),
    kind: z.literal(DeliveryActivityKind.Milestone),
    stopId: z.uuid(),
    stopLabel: z.string(),
    milestone: z.enum([StopMilestoneType.Arrival, StopMilestoneType.Departure]),
    oldValue: z.iso.datetime().nullable(),
    newValue: z.iso.datetime().nullable(),
    /** Absent on entries written before sources were recorded. */
    source: z.enum(["driver", "broker", "detected"]).optional(),
  }),
]);

export const activityResponseSchema =
  paginatedResponseSchema(activityEventSchema);

export class ActivityResponseDto extends createZodDto(activityResponseSchema) {}

export type DeliveryActivity = z.input<typeof activityEventSchema>;
