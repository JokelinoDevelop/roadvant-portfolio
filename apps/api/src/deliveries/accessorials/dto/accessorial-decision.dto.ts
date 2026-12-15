import {
  MAX_ACCESSORIAL_AMOUNT_CENTS,
  MAX_ACCESSORIAL_NOTE_LENGTH,
  MAX_DETENTION_MINUTES,
} from "@roadvant/shared/accessorials";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

const optionalNote = z
  .string()
  .trim()
  .max(MAX_ACCESSORIAL_NOTE_LENGTH)
  .nullish()
  .transform((value) => value || null);

export const accessorialDecisionSchema = z.strictObject({
  note: optionalNote,
});

export class AccessorialDecisionDto extends createZodDto(
  accessorialDecisionSchema
) {}

export type AccessorialDecision = z.infer<typeof accessorialDecisionSchema>;

/**
 * Exactly one of `minutes` (detention: the amount follows from the
 * snapshotted rate) or `amountCents`, with the reason for the change.
 */
export const adjustAccessorialSchema = z
  .strictObject({
    minutes: z.number().int().min(0).max(MAX_DETENTION_MINUTES).optional(),
    amountCents: z
      .number()
      .int()
      .min(0)
      .max(MAX_ACCESSORIAL_AMOUNT_CENTS)
      .optional(),
    note: z.string().trim().min(1).max(MAX_ACCESSORIAL_NOTE_LENGTH),
  })
  .refine(
    (body) => (body.minutes === undefined) !== (body.amountCents === undefined),
    { message: "Provide either minutes or amountCents", path: ["minutes"] }
  );

export class AdjustAccessorialDto extends createZodDto(
  adjustAccessorialSchema
) {}

export type AdjustAccessorial = z.infer<typeof adjustAccessorialSchema>;
