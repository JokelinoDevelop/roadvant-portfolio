import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import {
  finalizeProofFileResponseSchema,
  finalizeProofFileSchema,
  proofUploadResponseSchema,
  requestProofUploadSchema,
  saveStopProofSchema,
  stopProofResponseSchema,
} from "@/deliveries/proof/driver-proof.service";

export class RequestProofUploadDto extends createZodDto(
  requestProofUploadSchema
) {}

export class ProofUploadResponseDto extends createZodDto(
  proofUploadResponseSchema
) {}

export type ProofUploadResponseInput = z.input<
  typeof proofUploadResponseSchema
>;

export class FinalizeProofFileDto extends createZodDto(
  finalizeProofFileSchema
) {}

export class FinalizeProofFileResponseDto extends createZodDto(
  finalizeProofFileResponseSchema
) {}

export type FinalizeProofFileResponseInput = z.input<
  typeof finalizeProofFileResponseSchema
>;

export class SaveStopProofDto extends createZodDto(saveStopProofSchema) {}

export class StopProofResponseDto extends createZodDto(
  stopProofResponseSchema
) {}

export type StopProofResponseInput = z.input<typeof stopProofResponseSchema>;
