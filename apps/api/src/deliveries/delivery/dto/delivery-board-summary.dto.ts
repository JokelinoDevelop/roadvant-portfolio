import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const countSchema = z.number().int().min(0);

/** Today's stops of one type: how many are scheduled and how many are done. */
const todayStopsSchema = z.object({
  /** Stops whose window starts today, on loads that are not drafts or cancelled. */
  scheduled: countSchema,
  /** Those the driver has already departed. */
  done: countSchema,
});

/** A count with how long its oldest member has been in that state. */
const durationCountSchema = z.object({
  count: countSchema,
  /** Whole minutes for the longest one; null when the count is 0. */
  longestMinutes: countSchema.nullable(),
});

/**
 * The dispatch board's headline figures for the organization, within the
 * member's customer scope. Day boundaries use the organization's time zone.
 */
export const deliveryBoardSummaryResponseSchema = z.object({
  /**
   * Open loads by stage. Booked has no driver yet; at pickup is on site at a
   * pickup; dispatched has a driver and no stop departed; in transit is every
   * other active load.
   */
  stages: z.object({
    booked: countSchema,
    dispatched: countSchema,
    atPickup: countSchema,
    inTransit: countSchema,
  }),
  pickupsToday: todayStopsSchema,
  dropsToday: todayStopsSchema,
  /** Active loads whose driver is at their next stop. */
  onSite: durationCountSchema,
  /** Open loads whose next stop's window has closed without an arrival. */
  late: durationCountSchema,
  /** Open loads projected to miss their window, or without a driver close to pickup. */
  atRisk: countSchema,
  /** Loads completed today. */
  deliveredToday: countSchema,
});

export class DeliveryBoardSummaryResponseDto extends createZodDto(
  deliveryBoardSummaryResponseSchema
) {}

export type DeliveryBoardSummaryResponseInput = z.input<
  typeof deliveryBoardSummaryResponseSchema
>;
