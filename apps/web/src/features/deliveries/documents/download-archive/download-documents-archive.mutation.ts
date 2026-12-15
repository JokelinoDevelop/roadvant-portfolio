import { BrokerDocuments } from "@roadvant/api-client";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

/**
 * Downloads every document and proof photo of a load as one ZIP, saved
 * under the load number. Runs in the browser only (it creates a file link).
 */
export function useDownloadDocumentsArchive(
  deliveryId: string,
  loadNumber: string
) {
  return useMutation({
    mutationFn: async () => {
      const { data } = await BrokerDocuments.archive({
        path: { deliveryId },
        parseAs: "blob",
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: (archive) => {
      const url = URL.createObjectURL(archive);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${loadNumber} documents.zip`;
      link.click();
      // The click has started the download; the URL is no longer needed.
      setTimeout(() => URL.revokeObjectURL(url), 0);
    },
  });
}
