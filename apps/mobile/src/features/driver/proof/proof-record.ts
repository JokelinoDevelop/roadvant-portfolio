import {
  MAX_PROOF_NOTE_LENGTH,
  MAX_PROOF_TEXT_LENGTH,
  PROOF_OUTCOMES,
} from "@roadvant/shared/proof-of-delivery";
import { z } from "zod";

/**
 * The stop's proof record as queued on the phone and sent to the API. Stored
 * as JSON in device SQLite, so it is parsed again before it is sent.
 */
export const proofRecordSchema = z.object({
  outcome: z.enum(PROOF_OUTCOMES),
  receiverName: z.string().max(MAX_PROOF_TEXT_LENGTH).nullable(),
  sealNumber: z.string().max(MAX_PROOF_TEXT_LENGTH).nullable(),
  note: z.string().max(MAX_PROOF_NOTE_LENGTH).nullable(),
  capturedAt: z.iso.datetime({ offset: true }),
});

export type ProofRecord = z.infer<typeof proofRecordSchema>;

/** The latest queued record of a stop, or null when none is stored or it is unreadable. */
export function parseStoredRecord(record: string | null): ProofRecord | null {
  if (!record) {
    return null;
  }

  try {
    const parsed = proofRecordSchema.safeParse(JSON.parse(record));

    return parsed.success ? parsed.data : null;
  } catch {
    // Unreadable JSON is treated like a missing record; the driver re-enters it.
    return null;
  }
}
