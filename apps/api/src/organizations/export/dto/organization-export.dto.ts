import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const organizationExportResponseSchema = z.object({
  /** The organization's latest export, or null before the first one. */
  export: z
    .object({
      id: z.uuid(),
      status: z.enum(["pending", "ready", "failed"]),
      byteSize: z.number().int().nonnegative().nullable(),
      createdAt: isoDateTimeSchema,
      completedAt: isoDateTimeSchema.nullable(),
      /** When the file is deleted; null until it is ready. */
      expiresAt: isoDateTimeSchema.nullable(),
    })
    .nullable(),
});

export class OrganizationExportResponseDto extends createZodDto(
  organizationExportResponseSchema
) {}

export type OrganizationExportResponseInput = z.input<
  typeof organizationExportResponseSchema
>;

export const exportDownloadResponseSchema = z.object({
  /** A short-lived link to the ZIP file. */
  url: z.url(),
});

export class ExportDownloadResponseDto extends createZodDto(
  exportDownloadResponseSchema
) {}

export type ExportDownloadResponseInput = z.input<
  typeof exportDownloadResponseSchema
>;
