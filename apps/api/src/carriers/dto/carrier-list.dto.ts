import { CARRIER_STATUSES } from "@roadvant/shared/carriers";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import {
  paginatedResponseSchema,
  paginationSchema,
} from "@/common/schemas/pagination.schema";

export const CARRIER_SORT_FIELDS = [
  "name",
  "completedLoads",
  "onTimePercent",
] as const;

export const carrierListQuerySchema = paginationSchema.extend({
  /** Matches name, MC number or DOT number. */
  search: z.string().trim().max(100).optional(),
  /** Omit for both statuses. */
  status: z.enum(CARRIER_STATUSES).optional(),
  /** The archived directory instead of the current one. */
  archived: z.stringbool().default(false),
  /**
   * `onTimePercent` puts carriers with no measured stop last in either
   * direction; ties fall back to the name.
   */
  sortBy: z.enum(CARRIER_SORT_FIELDS).default("name"),
});

export class CarrierListQueryDto extends createZodDto(carrierListQuerySchema) {}

export type CarrierListQuery = z.infer<typeof carrierListQuerySchema>;

const carrierListResponseSchema = paginatedResponseSchema(
  z.object({
    id: z.uuid(),
    name: z.string(),
    mcNumber: z.string().nullable(),
    dotNumber: z.string().nullable(),
    status: z.enum(CARRIER_STATUSES),
    archivedAt: isoDateTimeSchema.nullable(),
    contactName: z.string().nullable(),
    contactPhone: z.string().nullable(),
    dispatchEmail: z.string().nullable(),
    /** Drivers in the carrier's address book that are not archived. */
    driverCount: z.number().int().nonnegative(),
    /**
     * Booked loads (not drafts, not cancelled) the organization gave the
     * carrier, among customers the viewer sees.
     */
    loadCount: z.number().int().nonnegative(),
    /** Loads the carrier completed, all time, among customers the viewer sees. */
    completedLoads: z.number().int().nonnegative(),
    /**
     * On-time share of those loads' stops, pickups and drop-offs together;
     * null until one has an arrival against an appointment end.
     */
    onTimePercent: z.number().nullable(),
    /** When the carrier last got a load that is not cancelled; null for none. */
    lastLoadAt: isoDateTimeSchema.nullable(),
    updatedAt: isoDateTimeSchema,
  })
);

export class CarrierListResponseDto extends createZodDto(
  carrierListResponseSchema
) {}

export type CarrierListResponseInput = z.input<
  typeof carrierListResponseSchema
>;
