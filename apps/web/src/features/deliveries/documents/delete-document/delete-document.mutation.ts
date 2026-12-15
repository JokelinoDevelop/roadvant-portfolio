import { BrokerDocuments } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "../../deliveries.queries";
import { documentsKeys } from "../documents.queries";

export function useDeleteDocument(
  organizationId: string,
  deliveryId: string,
  documentId: string
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      await BrokerDocuments.remove({
        path: { deliveryId, documentId },
        throwOnError: true,
      });
    },
    onSuccess: async () => {
      queryClient.removeQueries({
        queryKey: documentsKeys.download(
          organizationId,
          deliveryId,
          documentId
        ),
      });

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: documentsKeys.delivery(organizationId, deliveryId),
        }),
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.activityPages(organizationId, deliveryId),
        }),
      ]);

      toast.success("Document deleted.");
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
