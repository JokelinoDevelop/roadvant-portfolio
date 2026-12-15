import {
  ACCESSORIAL_KINDS,
  ACCESSORIAL_PARTIES,
  ACCESSORIAL_STATUSES,
} from "@roadvant/shared/accessorials";
import { geofenceShapeSchema } from "@roadvant/shared/geofence";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import { milestoneSource } from "@/core/database/schemas";

export const accessorialSchema = z.object({
  id: z.uuid(),
  stopId: z.uuid(),
  kind: z.enum(ACCESSORIAL_KINDS),
  /** `receivable` from the customer, `payable` to the carrier. */
  party: z.enum(ACCESSORIAL_PARTIES),
  status: z.enum(ACCESSORIAL_STATUSES),
  /** The approved customer charge a payable was derived from. */
  sourceAccessorialId: z.uuid().nullable(),
  /** The carrier a payable is owed to, fixed when it was created; null for receivables. */
  carrierId: z.uuid().nullable(),
  /** Billable minutes (detention only). */
  minutes: z.number().int().nullable(),
  /** Hourly rate the charge was calculated with (detention only). */
  rateCents: z.number().int().nullable(),
  freeMinutes: z.number().int().nullable(),
  roundingMinutes: z.number().int().nullable(),
  ruleSource: z.enum(["organization", "customer", "carrier"]).nullable(),
  waitStartedAt: isoDateTimeSchema.nullable(),
  waitEndedAt: isoDateTimeSchema.nullable(),
  amountCents: z.number().int(),
  currency: z.string(),
  paymentNote: z.string().nullable(),
  note: z.string().nullable(),
  adjustedAt: isoDateTimeSchema.nullable(),
  decidedAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
});

export class AccessorialResponseDto extends createZodDto(accessorialSchema) {}

export type AccessorialResponseInput = z.input<typeof accessorialSchema>;

/** The geofence visit proving the truck was at the stop (`deliveries/geofencing`). */
const presenceSchema = z.object({
  visitId: z.uuid(),
  enteredAt: isoDateTimeSchema,
  /** Null while the truck is still there. */
  exitedAt: isoDateTimeSchema.nullable(),
  dwellMinutes: z.number().int(),
  /** The visit's dwell differs from the recorded one by more than the review threshold. */
  disagreesWithRecorded: z.boolean(),
});

const accessorialStopSchema = z.object({
  stopId: z.uuid(),
  position: z.number().int(),
  type: z.enum(["pickup", "dropoff"]),
  locationName: z.string().nullable(),
  city: z.string().nullable(),
  timeZone: z.string(),
  appointmentStart: isoDateTimeSchema.nullable(),
  appointmentEnd: isoDateTimeSchema.nullable(),
  arrivedAt: isoDateTimeSchema.nullable(),
  departedAt: isoDateTimeSchema.nullable(),
  /** Who recorded each time; `detected` came from the truck's location. */
  arrivalSource: z.enum(milestoneSource.enumValues).nullable(),
  departureSource: z.enum(milestoneSource.enumValues).nullable(),
  /** Where the stop is and its arrival area, for the evidence map. */
  coordinates: z
    .object({ latitude: z.number(), longitude: z.number() })
    .nullable(),
  arrivalArea: geofenceShapeSchema.nullable(),
  /**
   * The counted wait under the current rules; null until both taps exist. A
   * stop's detention charge, when there is one, carries its own snapshot.
   */
  wait: z
    .object({
      waitMinutes: z.number().int(),
      freeMinutes: z.number().int(),
      billableMinutes: z.number().int(),
    })
    .nullable(),
  /** The visit proving presence; null without a detected visit at the stop. */
  presence: presenceSchema.nullable(),
});

export const deliveryAccessorialsResponseSchema = z.object({
  /** The rules a new detention charge would use now; rate null means off. */
  currentRules: z.object({
    freeMinutes: z.number().int(),
    rateCents: z.number().int().nullable(),
    roundingMinutes: z.number().int(),
    currency: z.string(),
    source: z.enum(["organization", "customer"]),
  }),
  /**
   * The load's current carrier and the detention terms it was booked with
   * (copied at assignment); null terms mirror the customer charge. Null without a carrier, and
   * for actors who cannot read rates (carrier pay is hidden from them).
   */
  carrier: z
    .object({
      id: z.uuid(),
      name: z.string(),
      detentionFreeMinutes: z.number().int().nullable(),
      detentionRateCents: z.number().int().nullable(),
    })
    .nullable(),
  /** Current stops in plan order. */
  stops: z.array(accessorialStopSchema),
  /** Oldest first. */
  accessorials: z.array(
    accessorialSchema.extend({
      decidedByName: z.string().nullable(),
      /** The payee carrier's current name; null for receivables. */
      carrierName: z.string().nullable(),
      /** The lumper receipt photo, valid until `urlsExpireAt`. */
      receiptUrl: z.url().nullable(),
    })
  ),
  /**
   * Sums of charges that are not waived, one per currency and party. Payable
   * rows and totals are left out for actors who cannot read rates.
   */
  totals: z.object({
    receivable: z.array(
      z.object({ currency: z.string(), amountCents: z.number().int() })
    ),
    payable: z.array(
      z.object({ currency: z.string(), amountCents: z.number().int() })
    ),
  }),
  urlsExpireAt: isoDateTimeSchema,
});

export class DeliveryAccessorialsResponseDto extends createZodDto(
  deliveryAccessorialsResponseSchema
) {}

export type DeliveryAccessorialsResponseInput = z.input<
  typeof deliveryAccessorialsResponseSchema
>;
