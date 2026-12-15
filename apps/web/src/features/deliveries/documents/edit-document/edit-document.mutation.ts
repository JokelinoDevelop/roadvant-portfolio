import { BrokerDocuments } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { documentsKeys } from "../documents.queries";
import type { EditDocumentValues } from "./edit-document-form.options";

export function useEditDocument(
  organizationId: string,
  deliveryId: string,
  documentId: string
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (values: EditDocumentValues) => {
      const { data } = await BrokerDocuments.update({
        body: values,
        path: { deliveryId, documentId },
        throwOnError: true,
      });

      return data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: documentsKeys.delivery(organizationId, deliveryId),
      });

      toast.success("Document saved.");
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
