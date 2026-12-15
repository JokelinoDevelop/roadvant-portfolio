import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const legalAcceptanceResponseSchema = z.object({
  /** Whether the user's latest acceptance covers the current versions. */
  hasAcceptedCurrent: z.boolean(),
  /**
   * The versions published now. Clients accept exactly these, so an app build
   * older or newer than the API still records what the live pages say.
   */
  current: z.object({
    termsVersion: z.string(),
    privacyVersion: z.string(),
  }),
});

export class LegalAcceptanceResponseDto extends createZodDto(
  legalAcceptanceResponseSchema
) {}

export type LegalAcceptanceResponseInput = z.input<
  typeof legalAcceptanceResponseSchema
>;

export const acceptLegalDocumentsSchema = z.object({
  /** The terms version from `GET /legal/acceptance`; must still be current. */
  termsVersion: z.string().trim().min(1).max(32),
  /** The privacy version from `GET /legal/acceptance`; must still be current. */
  privacyVersion: z.string().trim().min(1).max(32),
});

export class AcceptLegalDocumentsDto extends createZodDto(
  acceptLegalDocumentsSchema
) {}

export type AcceptLegalDocuments = z.infer<typeof acceptLegalDocumentsSchema>;
