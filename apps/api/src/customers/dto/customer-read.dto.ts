import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import { teamSummarySchema } from "@/teams/team-summary.schema";

const customerResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  archivedAt: isoDateTimeSchema.nullable(),
  organizationId: z.uuid(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  notes: z.string().nullable(),
  /** Overrides the organization's detention free time; null uses the default. */
  detentionFreeMinutes: z.number().int().nullable(),
  /** Overrides the organization's hourly detention rate; null uses the default. */
  detentionRateCents: z.number().int().nullable(),
  /** Where invoices go, as the multi-line block printed on them. */
  billingAddress: z.string().nullable(),
  /** Net payment terms in days; null when not agreed. */
  paymentTermsDays: z.number().int().nullable(),
  /** Display only: no credit enforcement. Set together with the currency. */
  creditLimitCents: z.number().int().nullable(),
  creditLimitCurrency: z.string().nullable(),
  createdBy: z.uuid(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  /** The teams the customer is on, by name. */
  teams: z.array(teamSummarySchema),
});

export class CustomerResponseDto extends createZodDto(customerResponseSchema) {}

export type CustomerResponseInput = z.input<typeof customerResponseSchema>;

export type CustomerResponseOutput = z.output<typeof customerResponseSchema>;
