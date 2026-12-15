import { useCallback, useState } from "react";

import { randomUuid } from "@/lib/random-uuid";

import { useSendMessage } from "./send-message.mutation";

export type OutboxMessage = {
  key: string;
  body: string;
  status: "sending" | "failed";
};

/**
 * The signed-in user's messages the server has not confirmed: sending, or
 * failed and waiting for a retry that re-sends the same body. A confirmed
 * message leaves the outbox once it is in the thread's cache. Held by the
 * chat's always-mounted panel, so closing the chat keeps failed messages.
 */
export function useMessageOutbox(organizationId: string, deliveryId: string) {
  const { mutateAsync: sendMessage } = useSendMessage(
    organizationId,
    deliveryId
  );

  const [messages, setMessages] = useState<OutboxMessage[]>([]);

  const deliver = useCallback(
    async (key: string, body: string) => {
      setMessages((current) =>
        current.map((message) =>
          message.key === key ? { ...message, status: "sending" } : message
        )
      );

      try {
        await sendMessage(body);

        setMessages((current) =>
          current.filter((message) => message.key !== key)
        );
      } catch {
        // Handled in full: the message stays in the thread, marked not sent,
        // and the mutation refreshed the thread in case it is now closed.
        setMessages((current) =>
          current.map((message) =>
            message.key === key ? { ...message, status: "failed" } : message
          )
        );
      }
    },
    [sendMessage]
  );

  const send = useCallback(
    (body: string) => {
      const key = randomUuid();

      setMessages((current) => [...current, { body, key, status: "sending" }]);

      void deliver(key, body);
    },
    [deliver]
  );

  const retry = useCallback(
    (message: OutboxMessage) => {
      void deliver(message.key, message.body);
    },
    [deliver]
  );

  return { messages, retry, send };
}

export type MessageOutbox = ReturnType<typeof useMessageOutbox>;
