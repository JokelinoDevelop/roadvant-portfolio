import type { DeliveryDocument } from "@/core/database/schemas";
import type { ObjectStorage } from "@/core/storage/object-storage";

/** Links are fetched when a document is opened, so they can be short-lived. */
export const DOCUMENT_DOWNLOAD_URL_TTL_SECONDS = 5 * 60;

/** A presigned GET that opens an uploaded document inline under its name. */
export async function signedDocumentDownload(
  storage: ObjectStorage,
  document: Pick<DeliveryDocument, "storageKey" | "displayName">
) {
  const url = await storage.createDownloadUrl(
    document.storageKey,
    DOCUMENT_DOWNLOAD_URL_TTL_SECONDS,
    { fileName: document.displayName }
  );

  return {
    url,
    expiresAt: new Date(Date.now() + DOCUMENT_DOWNLOAD_URL_TTL_SECONDS * 1000),
  };
}
