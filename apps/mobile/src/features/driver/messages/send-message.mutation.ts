import { DriverMessages } from "@roadvant/api-client";
import type { DriverMessagesControllerListResponse } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { InfiniteData } from "@tanstack/react-query";

import { driverKeys } from "../driver.keys";

/**
 * Sends one chat message to the broker. The outbox (`useMessageOutbox`)
 * shows the body until the server confirms it and keeps it in the thread,
 * marked not sent, when this fails. The confirmed message joins the newest
 * page before the outbox drops its copy. The outbox reuses one
 * `Idempotency-Key` for every attempt at a message, so a send whose
 * response was lost records once.
 */
export type OutgoingMessage = { body: string; idempotencyKey: string };

export function useSendMessage(userId: string, requestId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async ({ body, idempotencyKey }: OutgoingMessage) => {
      const { data } = await DriverMessages.send({
        path: { requestId },
        body: { body },
        headers: { "Idempotency-Key": idempotencyKey },
        throwOnError: true,
      });

      return data;
    },
    onSuccess: (message) => {
      const queryKey = driverKeys.messages(userId, requestId);

      client.setQueryData<InfiniteData<DriverMessagesControllerListResponse>>(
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
      void client.invalidateQueries({ queryKey });
    },
    // A closed delivery answers 409; the refreshed thread turns read-only.
    onError: () =>
      client.invalidateQueries({
        queryKey: driverKeys.messages(userId, requestId),
      }),
  });
}
