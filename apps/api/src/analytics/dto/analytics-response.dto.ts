import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const percentSchema = z.number().nullable();

const onTimeStatSchema = z.object({
  onTime: z.number().int(),
  late: z.number().int(),
  noData: z.number().int(),
  percent: percentSchema,
});

const dwellStatSchema = z.object({
  averageMinutes: z.number().nullable(),
});

const stopTypeStatSchema = z.object({
  onTime: onTimeStatSchema,
  dwell: dwellStatSchema,
});

/**
 * What the completed loads earned, in US cents. Carrier pay reveals the
 * margin, so the report carries it only for actors who may read rates.
 */
const financialsSchema = z.object({
  /** Customer rates of the loads that have one. */
  revenueCents: z.number().int(),
  /** Carrier rates of the loads that have one. */
  carrierCostCents: z.number().int(),
  /** Rate minus carrier rate over the loads with both rates; null when no load has both. */
  marginCents: z.number().int().nullable(),
  /** Loads with both rates, which the margin covers. */
  marginLoadCount: z.number().int(),
});

/** The same figures over the range of equal length just before. */
const previousSummarySchema = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  completed: z.number().int(),
  pickupOnTimePercent: percentSchema,
  dropoffOnTimePercent: percentSchema,
  /** Null for actors who cannot see carrier pay. */
  financials: financialsSchema.nullable(),
});

const summarySchema = z.object({
  deliveries: z.object({
    completed: z.number().int(),
    cancelled: z.number().int(),
    active: z.number().int(),
  }),
  pickup: stopTypeStatSchema,
  dropoff: stopTypeStatSchema,
  detentionCandidates: z.number().int(),
  detentionThresholdMinutes: z.number().int(),
  plannedMiles: z.number(),
  /** Null for actors who cannot see carrier pay. */
  financials: financialsSchema.nullable(),
  /** Null when the range before would start before year 1. */
  previous: previousSummarySchema.nullable(),
});

const trendPointSchema = z.object({
  bucketStart: z.iso.date(),
  completed: z.number().int(),
  /** Completed loads with at least one stop reached after its window closed. */
  lateLoads: z.number().int(),
  pickupOnTimePercent: percentSchema,
  dropoffOnTimePercent: percentSchema,
});

const driverRowSchema = z.object({
  driverId: z.uuid(),
  name: z.string(),
  /** The organization's roster entry for this driver; null when not on the roster. */
  rosterDriverId: z.uuid().nullable(),
  completed: z.number().int(),
  onTimePercent: percentSchema,
  averageDwellMinutes: z.number().nullable(),
  plannedMiles: z.number(),
});

const customerRowSchema = z.object({
  customerId: z.uuid(),
  name: z.string(),
  completed: z.number().int(),
  onTimePercent: percentSchema,
  detentionCandidates: z.number().int(),
  /** US cents over loads with both rates; null without carrier pay access or when no load has both rates. */
  marginCents: z.number().int().nullable(),
});

const carrierRowSchema = z.object({
  carrierId: z.uuid(),
  name: z.string(),
  completed: z.number().int(),
  onTimePercent: percentSchema,
  averageDwellMinutes: z.number().nullable(),
  detentionCandidates: z.number().int(),
  /** US cents over loads with both rates; null without carrier pay access or when no load has both rates. */
  marginCents: z.number().int().nullable(),
});

const laneEndSchema = z.object({
  city: z.string(),
  region: z.string().nullable(),
});

const laneRowSchema = z.object({
  origin: laneEndSchema,
  destination: laneEndSchema,
  completed: z.number().int(),
  onTimePercent: percentSchema,
  averageDwellMinutes: z.number().nullable(),
  detentionCandidates: z.number().int(),
  /** US cents over loads with both rates; null without carrier pay access or when no load has both rates. */
  marginCents: z.number().int().nullable(),
});

/** The place where most of one kind of trouble happened. */
const hotspotSchema = z.object({
  name: z.string().nullable(),
  city: z.string().nullable(),
  region: z.string().nullable(),
  /** Stops at this place with the trouble. */
  count: z.number().int(),
});

const analyticsResponseSchema = z.object({
  range: z.object({
    from: z.iso.date(),
    to: z.iso.date(),
    timeZone: z.string(),
  }),
  summary: summarySchema,
  trend: z.object({
    granularity: z.enum(["day", "week"]),
    points: z.array(trendPointSchema),
  }),
  drivers: z.array(driverRowSchema),
  customers: z.array(customerRowSchema),
  /** Completed loads moved by a hired carrier; loads without one are left out. */
  carriers: z.array(carrierRowSchema),
  /**
   * From the first pickup's city to the last drop-off's, most loads first, at
   * most 20. Loads with a stop missing its city are left out.
   */
  lanes: z.array(laneRowSchema),
  hotspots: z.object({
    /** The place with the most late drop-offs; null when none was late. */
    lateDropoff: hotspotSchema.nullable(),
    /** The place with the most detention candidates; null when there were none. */
    detention: hotspotSchema.nullable(),
  }),
});

export class AnalyticsResponseDto extends createZodDto(
  analyticsResponseSchema
) {}

export type AnalyticsResponseInput = z.input<typeof analyticsResponseSchema>;
