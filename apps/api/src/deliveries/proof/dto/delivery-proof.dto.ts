import {
  PROOF_FILE_KINDS,
  PROOF_OUTCOMES,
} from "@roadvant/shared/proof-of-delivery";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

const deliveryProofStopSchema = z.object({
  stopId: z.uuid(),
  /** `final_dropoff` is the delivery POD; `other` stops need no proof. */
  role: z.enum(["pickup", "final_dropoff", "other"]),
  /** What this stop's proof still lacks; empty when complete. */
  missingRequirements: z.array(
    z.enum(["bol_photo", "receiver_name", "exception_note"])
  ),
  proof: z
    .object({
      outcome: z.enum(PROOF_OUTCOMES),
      receiverName: z.string().nullable(),
      sealNumber: z.string().nullable(),
      note: z.string().nullable(),
      capturedAt: isoDateTimeSchema,
    })
    .nullable(),
  /** Uploaded files, oldest first. */
  files: z.array(
    z.object({
      id: z.uuid(),
      kind: z.enum(PROOF_FILE_KINDS),
      byteSize: z.number().int(),
      uploadedAt: isoDateTimeSchema,
      /** Presigned download URL, valid until `urlsExpireAt`. */
      url: z.url(),
    })
  ),
});

export const deliveryProofResponseSchema = z.object({
  /** Current stops in plan order. */
  stops: z.array(deliveryProofStopSchema),
  urlsExpireAt: isoDateTimeSchema,
});

export class DeliveryProofResponseDto extends createZodDto(
  deliveryProofResponseSchema
) {}

export type DeliveryProofResponseInput = z.input<
  typeof deliveryProofResponseSchema
>;
