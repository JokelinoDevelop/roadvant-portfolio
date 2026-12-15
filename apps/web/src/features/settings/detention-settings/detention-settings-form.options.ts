import type { AccessorialSettingsDto } from "@roadvant/api-client";
import {
  DETENTION_ROUNDING_OPTIONS,
  isSupportedCurrency,
} from "@roadvant/shared/accessorials";
import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

import { centsToMoneyInput } from "@/lib/money";
import {
  freeMinutesInputSchema,
  hourlyRateInputSchema,
  minutesToInput,
} from "@/lib/schemas/detention-inputs";

export const ROUNDING_ITEMS = DETENTION_ROUNDING_OPTIONS.map((minutes) => ({
  label: minutes === 1 ? "Exact minutes" : `${minutes} min`,
  value: String(minutes),
}));

export const detentionSettingsSchema = z
  .object({
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .refine(
        isSupportedCurrency,
        "Enter a currency code with cents, like USD, CAD or EUR."
      ),
    detentionFreeMinutes: freeMinutesInputSchema.refine(
      (minutes) => minutes !== null,
      "Enter the free time in minutes."
    ),
    detentionRate: hourlyRateInputSchema,
    detentionRoundingMinutes: z.string(),
  })
  .transform(
    (values): AccessorialSettingsDto => ({
      currency: values.currency,
      detentionFreeMinutes: values.detentionFreeMinutes ?? 0,
      detentionRateCents: values.detentionRate,
      detentionRoundingMinutes: Number(values.detentionRoundingMinutes),
    })
  );

export type DetentionSettingsValues = z.input<typeof detentionSettingsSchema>;

export function toDetentionSettingsValues(
  settings: AccessorialSettingsDto
): DetentionSettingsValues {
  return {
    currency: settings.currency,
    detentionFreeMinutes: minutesToInput(settings.detentionFreeMinutes),
    detentionRate: centsToMoneyInput(settings.detentionRateCents),
    detentionRoundingMinutes: String(settings.detentionRoundingMinutes),
  };
}

export const detentionSettingsFormOptions = (values: DetentionSettingsValues) =>
  formOptions({
    defaultValues: values,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: detentionSettingsSchema },
  });
