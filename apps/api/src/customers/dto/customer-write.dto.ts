import {
  isSupportedCurrency,
  MAX_DETENTION_FREE_MINUTES,
  MAX_DETENTION_RATE_CENTS,
} from "@roadvant/shared/accessorials";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { teamSummarySchema } from "@/teams/team-summary.schema";

import { optionalText } from "./customer-fields";

/** The largest value the integer column holds. */
const MAX_CREDIT_LIMIT_CENTS = 2_147_483_647;

const MAX_PAYMENT_TERMS_DAYS = 365;

const MAX_CUSTOMER_TEAMS = 50;

/** Null falls back to the organization default; undefined leaves a PATCH field unchanged. */
const detentionFreeMinutesOverride = z
  .number()
  .int()
  .min(0)
  .max(MAX_DETENTION_FREE_MINUTES)
  .nullable()
  .optional();

const detentionRateCentsOverride = z
  .number()
  .int()
  .min(0)
  .max(MAX_DETENTION_RATE_CENTS)
  .nullable()
  .optional();

/** Null clears; undefined leaves a PATCH field unchanged. */
const billingFields = {
  billingAddress: optionalText(1000),
  paymentTermsDays: z
    .number()
    .int()
    .min(0)
    .max(MAX_PAYMENT_TERMS_DAYS)
    .nullable()
    .optional(),
  creditLimitCents: z
    .number()
    .int()
    .min(0)
    .max(MAX_CREDIT_LIMIT_CENTS)
    .nullable()
    .optional(),
  creditLimitCurrency: z
    .string()
    .trim()
    .toUpperCase()
    .refine(isSupportedCurrency, "Use a supported ISO 4217 currency code")
    .nullable()
    .optional(),
};

type CreditLimitFields = {
  creditLimitCents?: number | null;
  creditLimitCurrency?: string | null;
};

/**
 * A credit limit is an amount in a currency: both are sent together, both
 * set or both null, so a stored limit never loses its currency.
 */
function hasConsistentCreditLimit(value: CreditLimitFields) {
  if (
    value.creditLimitCents === undefined &&
    value.creditLimitCurrency === undefined
  ) {
    return true;
  }

  return (
    value.creditLimitCents !== undefined &&
    value.creditLimitCurrency !== undefined &&
    (value.creditLimitCents === null) === (value.creditLimitCurrency === null)
  );
}

const creditLimitIssue = {
  message:
    "Send creditLimitCents and creditLimitCurrency together, both set or both null",
  path: ["creditLimitCurrency"],
};

export const createCustomerSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(200),
    email: optionalText(320).pipe(z.email().nullable().optional()),
    phone: optionalText(100),
    notes: optionalText(5000),
    detentionFreeMinutes: detentionFreeMinutesOverride,
    detentionRateCents: detentionRateCentsOverride,
    ...billingFields,
    /**
     * Teams the customer joins. A creator who sees only their teams' customers
     * must name one of their own when they are on several.
     */
    teamIds: z.array(z.uuid()).max(MAX_CUSTOMER_TEAMS).optional(),
  })
  .refine(hasConsistentCreditLimit, creditLimitIssue);

export class CreateCustomerDto extends createZodDto(createCustomerSchema) {}

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;

export const updateCustomerSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(200).optional(),
    email: optionalText(320).pipe(z.email().nullable().optional()),
    phone: optionalText(100),
    notes: optionalText(5000),
    detentionFreeMinutes: detentionFreeMinutesOverride,
    detentionRateCents: detentionRateCentsOverride,
    ...billingFields,
  })
  .refine(
    (value) => Object.values(value).some((v) => v !== undefined),
    "At least one customer field must be provided"
  )
  .refine(hasConsistentCreditLimit, creditLimitIssue);

export class UpdateCustomerDto extends createZodDto(updateCustomerSchema) {}

export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;

export const setCustomerTeamsSchema = z.strictObject({
  teamIds: z.array(z.uuid()).max(MAX_CUSTOMER_TEAMS),
});

export class SetCustomerTeamsDto extends createZodDto(setCustomerTeamsSchema) {}

const customerTeamsResponseSchema = z.object({
  teams: z.array(teamSummarySchema),
});

export class CustomerTeamsResponseDto extends createZodDto(
  customerTeamsResponseSchema
) {}

export type CustomerTeamsResponseInput = z.input<
  typeof customerTeamsResponseSchema
>;
