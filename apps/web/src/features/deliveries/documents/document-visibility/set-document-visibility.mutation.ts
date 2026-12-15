import { BrokerDocuments } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { documentsKeys } from "../documents.queries";

export function useSetDocumentVisibility(
  organizationId: string,
  deliveryId: string,
  documentId: string
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (visibleToDriver: boolean) => {
      const { data } = await BrokerDocuments.update({
        body: { visibleToDriver },
        path: { deliveryId, documentId },
        throwOnError: true,
      });

      return data;
    },
    onSuccess: async (document) => {
      await queryClient.invalidateQueries({
        queryKey: documentsKeys.delivery(organizationId, deliveryId),
      });

      toast.success(
        document.visibleToDriver
          ? "The driver can now open this document."
          : "The document is hidden from the driver."
      );
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
