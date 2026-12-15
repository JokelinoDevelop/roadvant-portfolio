import {
  deliveryDocumentFileIssue,
  isDeliveryDocumentContentType,
  MAX_DELIVERY_DOCUMENT_BYTES,
  MAX_DELIVERY_DOCUMENT_NAME_LENGTH,
} from "@roadvant/shared/delivery-documents";
import type {
  DeliveryDocumentContentType,
  DeliveryDocumentFileIssue,
} from "@roadvant/shared/delivery-documents";

/**
 * The file's content type as the API knows it. Browsers other than Safari
 * report HEIC photos with an empty type, so the extension decides there.
 */
export function documentContentType(file: File): string {
  if (file.type === "" && /\.hei[cf]$/iu.test(file.name)) {
    return "image/heic";
  }

  return file.type;
}

const ISSUE_MESSAGES = {
  unsupported_type: "Only PDF, JPEG, PNG and HEIC files can be attached.",
  empty: "This file is empty.",
  too_large: `Files can be at most ${MAX_DELIVERY_DOCUMENT_BYTES / (1024 * 1024)} MB.`,
} satisfies Record<DeliveryDocumentFileIssue, string>;

export type CheckedDocumentFile =
  | { ok: true; contentType: DeliveryDocumentContentType; displayName: string }
  | { ok: false; message: string };

/** Whether `file` can be uploaded, with the type and name to declare for it. */
export function checkDocumentFile(file: File): CheckedDocumentFile {
  const contentType = documentContentType(file);

  const issue = deliveryDocumentFileIssue({
    contentType,
    byteSize: file.size,
  });

  if (issue || !isDeliveryDocumentContentType(contentType)) {
    return { ok: false, message: ISSUE_MESSAGES[issue ?? "unsupported_type"] };
  }

  return {
    ok: true,
    contentType,
    displayName:
      file.name.trim().slice(0, MAX_DELIVERY_DOCUMENT_NAME_LENGTH) ||
      "Document",
  };
}
