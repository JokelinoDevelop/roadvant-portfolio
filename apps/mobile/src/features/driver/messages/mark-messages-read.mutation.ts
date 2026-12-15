import { DriverMessages } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { logger } from "@/lib/logger";

import { driverKeys } from "../driver.keys";

/**
 * Moves the driver's read marker to the newest message they have seen.
 * Repeating it is harmless: the marker never moves backwards.
 */
export function useMarkMessagesRead(userId: string, requestId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (messageId: string) => {
      await DriverMessages.markRead({
        path: { requestId },
        body: { messageId },
        throwOnError: true,
      });
    },
    onSuccess: () =>
      client.invalidateQueries({ queryKey: driverKeys.unreadMessages(userId) }),
    // Survived on purpose: the badge stays until the next message is marked.
    onError: (error) => {
      logger.warn("Could not mark delivery messages read", error);
    },
  });
}
