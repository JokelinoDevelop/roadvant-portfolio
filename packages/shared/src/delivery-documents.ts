/**
 * Delivery document vocabulary and upload limits. The API enforces them; the
 * web app checks files against the same rules before uploading so a broker
 * learns about a rejected file without a round trip.
 */

export const DELIVERY_DOCUMENT_KINDS = [
  "rate_confirmation",
  "bill_of_lading",
  "invoice",
  "receipt",
  "other",
] as const;

export type DeliveryDocumentKind = (typeof DELIVERY_DOCUMENT_KINDS)[number];

/**
 * PDFs and photos, stored exactly as uploaded. SVG and other active formats
 * are excluded on purpose: they could run script when opened from storage.
 */
export const DELIVERY_DOCUMENT_CONTENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/heic",
] as const;

export type DeliveryDocumentContentType =
  (typeof DELIVERY_DOCUMENT_CONTENT_TYPES)[number];

export const MAX_DELIVERY_DOCUMENT_BYTES = 25 * 1024 * 1024;

/** Pending and uploaded documents together; deleted ones no longer count. */
export const MAX_DOCUMENTS_PER_DELIVERY = 50;

export const MAX_DELIVERY_DOCUMENT_NAME_LENGTH = 200;

export type DeliveryDocumentFileIssue =
  | "unsupported_type"
  | "empty"
  | "too_large";

/** Why a file cannot be uploaded as a delivery document, or null when it can. */
export function deliveryDocumentFileIssue(file: {
  contentType: string;
  byteSize: number;
}): DeliveryDocumentFileIssue | null {
  if (!isDeliveryDocumentContentType(file.contentType)) {
    return "unsupported_type";
  }

  if (file.byteSize <= 0) {
    return "empty";
  }

  return file.byteSize > MAX_DELIVERY_DOCUMENT_BYTES ? "too_large" : null;
}

export function isDeliveryDocumentContentType(
  contentType: string
): contentType is DeliveryDocumentContentType {
  // SAFETY: widening the tuple to string[] only lets `includes` accept any string.
  return (DELIVERY_DOCUMENT_CONTENT_TYPES as readonly string[]).includes(
    contentType
  );
}
