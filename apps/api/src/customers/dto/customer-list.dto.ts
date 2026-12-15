import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import {
  paginationSchema,
  paginatedResponseSchema,
} from "@/common/schemas/pagination.schema";
import { teamSummarySchema } from "@/teams/team-summary.schema";

export const CUSTOMER_SORT_FIELDS = [
  "name",
  "loadCount",
  "onTimePercent",
  "lastLoadAt",
] as const;

export const customerListQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["active", "archived"]).default("active"),
  /** Only customers on this team. */
  teamId: z.uuid().optional(),
  /** Only customers on no team. */
  withoutTeam: z.stringbool().default(false),
  /**
   * `onTimePercent` and `lastLoadAt` put customers with no figure last in
   * either direction; ties fall back to the name.
   */
  sortBy: z.enum(CUSTOMER_SORT_FIELDS).default("name"),
});

export class CustomerListQueryDto extends createZodDto(
  customerListQuerySchema
) {}

export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;

const customerListResponseSchema = paginatedResponseSchema(
  z.object({
    id: z.uuid(),
    name: z.string(),
    archivedAt: isoDateTimeSchema.nullable(),
    organizationId: z.uuid(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
    notes: z.string().nullable(),
    detentionFreeMinutes: z.number().int().nullable(),
    detentionRateCents: z.number().int().nullable(),
    billingAddress: z.string().nullable(),
    paymentTermsDays: z.number().int().nullable(),
    creditLimitCents: z.number().int().nullable(),
    creditLimitCurrency: z.string().nullable(),
    createdBy: z.uuid(),
    createdAt: isoDateTimeSchema,
    updatedAt: isoDateTimeSchema,
    teams: z.array(teamSummarySchema),
    /** The customer's loads, all time, cancelled ones excluded. */
    loadCount: z.number().int().nonnegative(),
    /** Those of its loads that are neither completed nor cancelled. */
    openLoads: z.number().int().nonnegative(),
    /**
     * On-time share of its completed loads' stops, pickups and drop-offs
     * together; null until one has an arrival against an appointment end.
     */
    onTimePercent: z.number().nullable(),
    /** When its most recent load that is not cancelled was created. */
    lastLoadAt: isoDateTimeSchema.nullable(),
  })
);

export class CustomerListResponseDto extends createZodDto(
  customerListResponseSchema
) {}

export type CustomerListResponseInput = z.input<
  typeof customerListResponseSchema
>;
