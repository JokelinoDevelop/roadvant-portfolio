import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { isPreviewableImage } from "../document-labels";
import { documentsQueries } from "../documents.queries";
import type { DeliveryDocument } from "../documents.types";

/**
 * Opens a document through a fresh signed link: JPEG and PNG in the
 * lightbox, everything else (PDFs, HEIC) in a new tab the browser renders.
 */
export function useOpenDocument(
  organizationId: string,
  deliveryId: string,
  onPreviewImage: (document: DeliveryDocument, url: string) => void
) {
  const queryClient = useQueryClient();

  function fetchLink(document: DeliveryDocument) {
    return queryClient.fetchQuery(
      documentsQueries.download(organizationId, deliveryId, document.id)
    );
  }

  return async (document: DeliveryDocument) => {
    if (isPreviewableImage(document.contentType)) {
      try {
        const { url } = await fetchLink(document);

        onPreviewImage(document, url);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error));
      }

      return;
    }

    // Opened before the request so the popup blocker sees a click, then
    // pointed at the link once it arrives.
    const tab = window.open("about:blank", "_blank");

    try {
      const { url } = await fetchLink(document);

      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.location.assign(url);
      }
    } catch (error) {
      tab?.close();
      toast.error(error instanceof Error ? error.message : String(error));
    }
  };
}
