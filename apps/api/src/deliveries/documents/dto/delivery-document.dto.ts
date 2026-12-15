import {
  DELIVERY_DOCUMENT_CONTENT_TYPES,
  DELIVERY_DOCUMENT_KINDS,
  MAX_DELIVERY_DOCUMENT_BYTES,
  MAX_DELIVERY_DOCUMENT_NAME_LENGTH,
} from "@roadvant/shared/delivery-documents";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

/** Trimmed, single-line, and never blank: it becomes a download file name. */
const displayNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_DELIVERY_DOCUMENT_NAME_LENGTH)
  .regex(/^[^\p{Cc}]*$/u, "Must not contain control characters");

export const requestDocumentUploadSchema = z.strictObject({
  kind: z.enum(DELIVERY_DOCUMENT_KINDS),
  displayName: displayNameSchema,
  contentType: z.enum(DELIVERY_DOCUMENT_CONTENT_TYPES),
  byteSize: z.number().int().positive().max(MAX_DELIVERY_DOCUMENT_BYTES),
});

export class RequestDocumentUploadDto extends createZodDto(
  requestDocumentUploadSchema
) {}

export type RequestDocumentUpload = z.infer<typeof requestDocumentUploadSchema>;

export const documentUploadResponseSchema = z.object({
  documentId: z.uuid(),
  /** PUT the file here with the declared `Content-Type`, then finalize. */
  upload: z.object({ url: z.url(), expiresAt: isoDateTimeSchema }),
});

export class DocumentUploadResponseDto extends createZodDto(
  documentUploadResponseSchema
) {}

export type DocumentUploadResponseInput = z.input<
  typeof documentUploadResponseSchema
>;

export const updateDocumentSchema = z
  .strictObject({
    displayName: displayNameSchema.optional(),
    kind: z.enum(DELIVERY_DOCUMENT_KINDS).optional(),
    visibleToDriver: z.boolean().optional(),
  })
  .refine(
    (value) => Object.values(value).some((field) => field !== undefined),
    "At least one document field must be provided"
  );

export class UpdateDocumentDto extends createZodDto(updateDocumentSchema) {}

export type UpdateDocument = z.infer<typeof updateDocumentSchema>;

export const deliveryDocumentSchema = z.object({
  id: z.uuid(),
  kind: z.enum(DELIVERY_DOCUMENT_KINDS),
  displayName: z.string(),
  contentType: z.string(),
  byteSize: z.number().int(),
  visibleToDriver: z.boolean(),
  uploadedAt: isoDateTimeSchema,
  uploadedBy: z.object({ id: z.uuid(), name: z.string() }),
});

export class DeliveryDocumentDto extends createZodDto(deliveryDocumentSchema) {}

export type DeliveryDocumentInput = z.input<typeof deliveryDocumentSchema>;

export const deliveryDocumentListSchema = z.object({
  /** Uploaded documents, newest first. */
  data: z.array(deliveryDocumentSchema),
});

export class DeliveryDocumentListDto extends createZodDto(
  deliveryDocumentListSchema
) {}

export type DeliveryDocumentListInput = z.input<
  typeof deliveryDocumentListSchema
>;

export const documentDownloadSchema = z.object({
  /** Presigned GET, served inline under the document's name. */
  url: z.url(),
  expiresAt: isoDateTimeSchema,
});

export class DocumentDownloadDto extends createZodDto(documentDownloadSchema) {}

export type DocumentDownloadInput = z.input<typeof documentDownloadSchema>;
