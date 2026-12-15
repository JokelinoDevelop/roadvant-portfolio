import {
  MAX_ACCESSORIAL_AMOUNT_CENTS,
  MAX_LUMPER_PAYMENT_NOTE_LENGTH,
} from "@roadvant/shared/accessorials";
import {
  MAX_PROOF_FILE_BYTES,
  MAX_PROOF_NOTE_LENGTH,
  MAX_PROOF_TEXT_LENGTH,
  PROOF_FILE_CONTENT_TYPE,
  PROOF_FILE_KINDS,
  PROOF_OUTCOMES,
} from "@roadvant/shared/proof-of-delivery";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

/** Optional free text: trimmed, and blank becomes null. */
function optionalText(maxLength: number) {
  return z
    .string()
    .trim()
    .max(maxLength)
    .nullish()
    .transform((value) => value || null);
}

export const requestProofUploadSchema = z.strictObject({
  /** Generated and persisted by the phone; retrying with it is idempotent. */
  fileId: z.uuid(),
  kind: z.enum(PROOF_FILE_KINDS),
  contentType: z.literal(PROOF_FILE_CONTENT_TYPE),
  byteSize: z.number().int().positive().max(MAX_PROOF_FILE_BYTES),
});

export type RequestProofUpload = z.infer<typeof requestProofUploadSchema>;

export const proofUploadResponseSchema = z.object({
  fileId: z.uuid(),
  /** `uploaded` when an earlier attempt already finished; nothing is left to upload. */
  status: z.enum(["pending", "uploaded"]),
  /** Present while pending: PUT the file to `url` with the declared `Content-Type`. */
  upload: z.object({ url: z.url(), expiresAt: isoDateTimeSchema }).nullable(),
});

/** What the driver paid a lumper, reported with the receipt photo. */
export const lumperChargeSchema = z.strictObject({
  amountCents: z.number().int().positive().max(MAX_ACCESSORIAL_AMOUNT_CENTS),
  /** How the driver paid (company card, cash, comcheck…), in their words. */
  paymentNote: optionalText(MAX_LUMPER_PAYMENT_NOTE_LENGTH),
});

export type LumperCharge = z.infer<typeof lumperChargeSchema>;

/**
 * `lumper` is required for a `lumper_receipt` file and rejected for others.
 * The body is optional: app versions from before lumper receipts send none.
 */
export const finalizeProofFileSchema = z
  .strictObject({ lumper: lumperChargeSchema.optional() })
  .default({});

export type FinalizeProofFile = z.infer<typeof finalizeProofFileSchema>;

export const finalizeProofFileResponseSchema = z.object({
  fileId: z.uuid(),
  status: z.literal("uploaded"),
});

export const saveStopProofSchema = z
  .strictObject({
    outcome: z.enum(PROOF_OUTCOMES),
    receiverName: optionalText(MAX_PROOF_TEXT_LENGTH),
    sealNumber: optionalText(MAX_PROOF_TEXT_LENGTH),
    note: optionalText(MAX_PROOF_NOTE_LENGTH),
    /** Device time of capture; the phone may send it hours later. */
    capturedAt: z.iso.datetime({ offset: true }),
  })
  .refine((proof) => proof.outcome === "clean" || proof.note !== null, {
    message: "A note is required when the outcome is not clean",
    path: ["note"],
  });

export type SaveStopProof = z.infer<typeof saveStopProofSchema>;

export const stopProofResponseSchema = z.object({
  stopId: z.uuid(),
  outcome: z.enum(PROOF_OUTCOMES),
  receiverName: z.string().nullable(),
  sealNumber: z.string().nullable(),
  note: z.string().nullable(),
  capturedAt: isoDateTimeSchema,
});
