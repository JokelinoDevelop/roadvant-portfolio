import { DELIVERY_DOCUMENT_KINDS } from "@roadvant/shared/delivery-documents";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import { documentDownloadSchema } from "@/deliveries/documents/dto/delivery-document.dto";

export const driverDocumentListSchema = z.object({
  /** Documents the broker shared with the driver, newest first. */
  data: z.array(
    z.object({
      id: z.uuid(),
      kind: z.enum(DELIVERY_DOCUMENT_KINDS),
      displayName: z.string(),
      contentType: z.string(),
      byteSize: z.number().int(),
      uploadedAt: isoDateTimeSchema,
    })
  ),
});

export class DriverDocumentListDto extends createZodDto(
  driverDocumentListSchema
) {}

export type DriverDocumentListInput = z.input<typeof driverDocumentListSchema>;

/** The same signed link contract the broker receives. */
export class DriverDocumentDownloadDto extends createZodDto(
  documentDownloadSchema
) {}

export type DriverDocumentDownloadInput = z.input<
  typeof documentDownloadSchema
>;
