import type { DeliveryDocumentKind } from "@roadvant/shared/delivery-documents";
import { DELIVERY_DOCUMENT_KINDS } from "@roadvant/shared/delivery-documents";

export const DOCUMENT_KIND_LABELS = {
  rate_confirmation: "Rate confirmation",
  bill_of_lading: "Bill of lading",
  invoice: "Invoice",
  receipt: "Receipt",
  other: "Other",
} satisfies Record<DeliveryDocumentKind, string>;

export const DOCUMENT_KIND_ITEMS = DELIVERY_DOCUMENT_KINDS.map((kind) => ({
  label: DOCUMENT_KIND_LABELS[kind],
  value: kind,
}));

const sizeFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

/** "820 KB", "4.2 MB": binary units, as file managers show them. */
export function formatFileSize(byteSize: number) {
  if (byteSize < 1024 * 1024) {
    return `${sizeFormat.format(Math.max(1, byteSize / 1024))} KB`;
  }

  return `${sizeFormat.format(byteSize / (1024 * 1024))} MB`;
}

/** Images a browser can show in the lightbox; HEIC opens in a new tab instead. */
export function isPreviewableImage(contentType: string) {
  return contentType === "image/jpeg" || contentType === "image/png";
}
