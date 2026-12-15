import { isSupportedCurrency } from "@roadvant/shared/accessorials";
import { z } from "zod";

import { MONEY_INPUT_PATTERN, moneyInputToCents } from "@/lib/money";
import {
  freeMinutesInputSchema,
  hourlyRateInputSchema,
} from "@/lib/schemas/detention-inputs";

const MAX_PAYMENT_TERMS_DAYS = 365;

/** Typed whole days; empty means no terms agreed. */
const paymentTermsInputSchema = z
  .string()
  .trim()
  .regex(/^\d*$/u, "Enter whole days.")
  .refine(
    (value) => value === "" || Number(value) <= MAX_PAYMENT_TERMS_DAYS,
    `At most ${MAX_PAYMENT_TERMS_DAYS} days.`
  )
  .transform((value) => (value === "" ? null : Number(value)));

export const customerFieldsSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a company name").max(200),
    email: z
      .union([z.literal(""), z.email()])
      .transform((value) => value.trim()),
    phone: z.string().trim().max(100),
    notes: z.string().trim().max(5000),
    /** Empty uses the organization's detention free time. */
    detentionFreeMinutes: freeMinutesInputSchema,
    /** Empty uses the organization's hourly detention rate. */
    detentionRate: hourlyRateInputSchema,
    billingAddress: z.string().trim().max(1000),
    paymentTermsDays: paymentTermsInputSchema,
    /** Empty means no credit limit; the currency is then ignored. */
    creditLimit: z
      .string()
      .trim()
      .regex(MONEY_INPUT_PATTERN, "Enter an amount like 50000 or 50000.50."),
    creditLimitCurrency: z.string().trim().toUpperCase(),
  })
  .superRefine((fields, ctx) => {
    if (
      fields.creditLimit &&
      !isSupportedCurrency(fields.creditLimitCurrency)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["creditLimitCurrency"],
        message: "Choose the credit limit's currency.",
      });
    }
  })
  .transform(
    ({ detentionRate, creditLimit, creditLimitCurrency, ...fields }) => {
      const creditLimitCents = moneyInputToCents(creditLimit);

      return {
        ...fields,
        detentionRateCents: detentionRate,
        creditLimitCents,
        // The API stores a limit and its currency together, or neither.
        creditLimitCurrency:
          creditLimitCents === null ? null : creditLimitCurrency,
      };
    }
  );

/** What the form edits: every field as typed. */
export type CustomerFieldsValues = z.input<typeof customerFieldsSchema>;

/** What the API receives. */
export type CustomerFieldsPayload = z.output<typeof customerFieldsSchema>;

/** A blank customer whose credit limit, once typed, is in `defaultCurrency`. */
export function emptyCustomerFields(
  defaultCurrency: string
): CustomerFieldsValues {
  return {
    name: "",
    email: "",
    phone: "",
    notes: "",
    detentionFreeMinutes: "",
    detentionRate: "",
    billingAddress: "",
    paymentTermsDays: "",
    creditLimit: "",
    creditLimitCurrency: defaultCurrency,
  };
}
