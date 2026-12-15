import { BrokerMessages } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { InfiniteData } from "@tanstack/react-query";

import { messagesKeys } from "../messages.queries";
import type { DeliveryMessagesPage } from "../messages.types";

/**
 * Sends one chat message. The outbox (`useMessageOutbox`) shows the body
 * until the server confirms it and keeps it in the thread, marked not sent,
 * when this fails, so there is no cache entry to roll back. The confirmed
 * message joins the newest page before the outbox drops its copy.
 */
export function useSendMessage(organizationId: string, deliveryId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: string) => {
      const { data } = await BrokerMessages.send({
        path: { deliveryId },
        body: { body },
        throwOnError: true,
      });

      return data;
    },
    onSuccess: (message) => {
      const queryKey = messagesKeys.thread(organizationId, deliveryId);

      queryClient.setQueryData<InfiniteData<DeliveryMessagesPage>>(
        queryKey,
        (thread) => {
          const [newest, ...older] = thread?.pages ?? [];

          if (
            !(thread && newest) ||
            newest.data.some(({ id }) => id === message.id)
          ) {
            return thread;
          }

          return {
            ...thread,
            pages: [{ ...newest, data: [message, ...newest.data] }, ...older],
          };
        }
      );

      // Refreshes the Seen marker; the message itself is already shown.
      void queryClient.invalidateQueries({ queryKey });
    },
    // The outbox marks the message not sent in the thread instead of a toast.
    // A closed delivery answers 409; the refreshed thread turns read-only.
    onError: async () => {
      await queryClient.invalidateQueries({
        queryKey: messagesKeys.thread(organizationId, deliveryId),
      });
    },
    retry: false,
  });
}
