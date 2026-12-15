import { MAX_ACCESSORIAL_NOTE_LENGTH } from "@roadvant/shared/accessorials";
import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

import { centsToMoneyInput, MONEY_INPUT_PATTERN } from "@/lib/money";

import type { Accessorial } from "../accessorials.queries";

const noteSchema = z
  .string()
  .trim()
  .min(1, "Explain the adjustment.")
  .max(MAX_ACCESSORIAL_NOTE_LENGTH);

/** Detention is adjusted by billable minutes; the amount follows from its snapshotted rate. */
const adjustMinutesSchema = z.object({
  value: z
    .string()
    .trim()
    .regex(/^\d{1,5}$/u, "Enter whole minutes."),
  note: noteSchema,
});

/** A lumper charge is adjusted by its amount. */
const adjustAmountSchema = z.object({
  value: z
    .string()
    .trim()
    .min(1, "Enter the amount.")
    .regex(MONEY_INPUT_PATTERN, "Enter an amount like 185 or 185.50."),
  note: noteSchema,
});

export type AdjustAccessorialValues = z.infer<typeof adjustAmountSchema>;

export function adjustAccessorialFormOptions(accessorial: Accessorial) {
  const byMinutes = accessorial.kind === "detention";

  const defaultValues: AdjustAccessorialValues = {
    value: byMinutes
      ? String(accessorial.minutes ?? 0)
      : centsToMoneyInput(accessorial.amountCents),
    note: "",
  };

  return formOptions({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: {
      onDynamic: byMinutes ? adjustMinutesSchema : adjustAmountSchema,
    },
  });
}
