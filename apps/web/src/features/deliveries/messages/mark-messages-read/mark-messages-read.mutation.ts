import { BrokerMessages } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "../../deliveries.queries";
import { messagesKeys } from "../messages.queries";

/**
 * Moves the signed-in user's read marker to the newest message they have
 * seen. Repeating it is harmless: the marker never moves backwards.
 */
export function useMarkMessagesRead(
  organizationId: string,
  deliveryId: string
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (messageId: string) => {
      await BrokerMessages.markRead({
        path: { deliveryId },
        body: { messageId },
        throwOnError: true,
      });
    },
    // Unread messages are also a Needs attention reason in the list.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: messagesKeys.unread(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.organizationLists(organizationId),
        }),
      ]),
    onError: (error) => {
      toast.error(`Couldn't mark messages as read: ${error.message}`);
    },
  });
}
