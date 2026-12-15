import { BrokerDocuments } from "@roadvant/api-client";
import type {
  DeliveryDocumentKind,
  DeliveryDocumentContentType,
} from "@roadvant/shared/delivery-documents";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { putFile } from "@/lib/put-file";

import { deliveriesKeys } from "../../deliveries.queries";
import { documentsKeys } from "../documents.queries";

export type UploadDocumentVariables = {
  file: File;
  kind: DeliveryDocumentKind;
  contentType: DeliveryDocumentContentType;
  displayName: string;
  onProgress: (fraction: number) => void;
};

/**
 * Registers the document, uploads it straight to storage and finalizes it.
 * Errors are shown on the file's row by the caller, which may hold several
 * files at once, so this hook does not toast them.
 */
export function useUploadDocument(organizationId: string, deliveryId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      file,
      kind,
      contentType,
      displayName,
      onProgress,
    }: UploadDocumentVariables) => {
      const { data: registered } = await BrokerDocuments.requestUpload({
        body: { kind, displayName, contentType, byteSize: file.size },
        path: { deliveryId },
        throwOnError: true,
      });

      await putFile(registered.upload.url, file, contentType, onProgress);

      const { data: uploaded } = await BrokerDocuments.finalize({
        path: { deliveryId, documentId: registered.documentId },
        throwOnError: true,
      });

      return uploaded;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: documentsKeys.delivery(organizationId, deliveryId),
        }),
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.activityPages(organizationId, deliveryId),
        }),
      ]);
    },
  });
}
