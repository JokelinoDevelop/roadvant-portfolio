import { randomUUID } from "expo-crypto";
import { useCallback, useRef, useState } from "react";

import { useSendMessage } from "./send-message.mutation";

export type OutboxMessage = {
  key: string;
  body: string;
  /** Sent with every attempt, so a retry never posts the message twice. */
  idempotencyKey: string;
  status: "sending" | "failed";
};

/**
 * The driver's messages the server has not confirmed: sending, or failed
 * and waiting for a retry that re-sends the same body. A confirmed message
 * leaves the outbox once it is in the thread's cache. Lives as long as the
 * chat screen, like a draft would.
 */
export function useMessageOutbox(userId: string, requestId: string) {
  const { mutateAsync: sendMessage } = useSendMessage(userId, requestId);
  const [messages, setMessages] = useState<OutboxMessage[]>([]);
  const nextKey = useRef(0);

  const deliver = useCallback(
    async ({ key, body, idempotencyKey }: OutboxMessage) => {
      setMessages((current) =>
        current.map((message) =>
          message.key === key ? { ...message, status: "sending" } : message
        )
      );

      try {
        await sendMessage({ body, idempotencyKey });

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
      nextKey.current += 1;

      const message: OutboxMessage = {
        key: `outbox-${nextKey.current}`,
        body,
        idempotencyKey: randomUUID(),
        status: "sending",
      };

      setMessages((current) => [...current, message]);

      void deliver(message);
    },
    [deliver]
  );

  const retry = useCallback(
    (message: OutboxMessage) => {
      void deliver(message);
    },
    [deliver]
  );

  return { messages, retry, send };
}
