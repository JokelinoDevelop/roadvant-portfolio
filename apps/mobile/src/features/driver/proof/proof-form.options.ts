import { MAX_LUMPER_PAYMENT_NOTE_LENGTH } from "@roadvant/shared/accessorials";
import {
  MAX_PROOF_NOTE_LENGTH,
  MAX_PROOF_TEXT_LENGTH,
  missingProofRequirements,
  PROOF_FILE_KINDS,
  PROOF_OUTCOMES,
} from "@roadvant/shared/proof-of-delivery";
import type {
  ProofRequirement,
  ProofStopRole,
} from "@roadvant/shared/proof-of-delivery";
import { formOptions, revalidateLogic } from "@tanstack/react-form";
import { z } from "zod";

import { parseAmountToCents } from "./lumper-charge";
import type { ProofRecord } from "./proof-record";
import type { CapturedLumperReceipt } from "./queue-stop-proof";

const capturedFileSchema = z.object({
  id: z.uuid(),
  kind: z.enum(PROOF_FILE_KINDS),
  localUri: z.string().min(1),
  byteSize: z.number().int().positive(),
});

const lumperReceiptSchema = z.object({
  file: capturedFileSchema,
  /** As typed; validated by {@link parseAmountToCents}. */
  amount: z.string(),
  paymentNote: z.string().trim().max(MAX_LUMPER_PAYMENT_NOTE_LENGTH),
});

const proofFormSchema = z.object({
  outcome: z.enum(PROOF_OUTCOMES),
  receiverName: z.string().trim().max(MAX_PROOF_TEXT_LENGTH),
  sealNumber: z.string().trim().max(MAX_PROOF_TEXT_LENGTH),
  note: z.string().trim().max(MAX_PROOF_NOTE_LENGTH),
  /** New captures in this session; earlier ones are already queued. */
  files: z.array(capturedFileSchema),
  /** Lumper receipts photographed in this session, each with what was paid. */
  lumperReceipts: z.array(lumperReceiptSchema),
});

export type ProofFormValues = z.infer<typeof proofFormSchema>;

const requirementIssues: Record<
  ProofRequirement,
  { path: keyof ProofFormValues; message: string }
> = {
  bol_photo: { path: "files", message: "Take a photo of the BOL." },
  receiver_name: {
    path: "receiverName",
    message: "Enter who received the load.",
  },
  exception_note: {
    path: "note",
    message: "Describe what was damaged, short or refused.",
  },
};

/** A blank form; also types sub-forms built with `withForm`. */
export const EMPTY_PROOF_FORM_VALUES: ProofFormValues = {
  outcome: "clean",
  receiverName: "",
  sealNumber: "",
  note: "",
  files: [],
  lumperReceipts: [],
};

type ProofFormContext = {
  role: ProofStopRole;
  /** BOL photos of this stop already in the upload queue. */
  hasQueuedBolPhoto: boolean;
  /** The stop's last saved record, to edit instead of starting over. */
  savedRecord: ProofRecord | null;
};

/** The stop's requirements, from the shared rules the server also reports by. */
export function proofFormOptions({
  role,
  hasQueuedBolPhoto,
  savedRecord,
}: ProofFormContext) {
  const schema = proofFormSchema.superRefine((values, context) => {
    const missing = missingProofRequirements(role, {
      hasBolPhoto:
        hasQueuedBolPhoto ||
        values.files.some((file) => file.kind === "bol_photo"),
      receiverName: values.receiverName,
      outcome: values.outcome,
      note: values.note,
    });

    for (const requirement of missing) {
      const { path, message } = requirementIssues[requirement];
      context.addIssue({ code: "custom", path: [path], message });
    }

    for (const [index, receipt] of values.lumperReceipts.entries()) {
      if (parseAmountToCents(receipt.amount) === null) {
        context.addIssue({
          code: "custom",
          path: ["lumperReceipts", index, "amount"],
          message: "Enter the amount paid, like 185.00.",
        });
      }
    }
  });

  const defaultValues: ProofFormValues = {
    ...EMPTY_PROOF_FORM_VALUES,
    outcome: savedRecord?.outcome ?? "clean",
    receiverName: savedRecord?.receiverName ?? "",
    sealNumber: savedRecord?.sealNumber ?? "",
    note: savedRecord?.note ?? "",
  };

  return formOptions({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: schema },
  });
}

/** The record to queue: blank text becomes null, the capture time is now. */
export function toProofRecord(values: ProofFormValues): ProofRecord {
  return {
    outcome: values.outcome,
    receiverName: values.receiverName.trim() || null,
    sealNumber: values.sealNumber.trim() || null,
    note: values.note.trim() || null,
    capturedAt: new Date().toISOString(),
  };
}

/** The receipts to queue with their charges; call only after validation passed. */
export function toLumperReceipts(
  values: ProofFormValues
): CapturedLumperReceipt[] {
  return values.lumperReceipts.flatMap(({ file, amount, paymentNote }) => {
    const amountCents = parseAmountToCents(amount);

    return amountCents === null
      ? []
      : [
          {
            file,
            charge: { amountCents, paymentNote: paymentNote.trim() || null },
          },
        ];
  });
}
