import { ApiError, DriverDeliveries } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import Toast from "react-native-toast-message";

import { logger } from "@/lib/logger";

import { driverKeys } from "../driver.keys";
import { useDriverDecisionSession } from "../request-decision/use-driver-decision-session";
import type {
  DriverProgressAction,
  ProgressCommandKey,
} from "../tracking/storage/progress-command-store";
import { progressCommandStore } from "../tracking/storage/tracking-database";
import { stopOwnTracking } from "./stop-own-tracking";

export type DriverProgressVariables = {
  action: DriverProgressAction;
  /** Present for arrival and departure. */
  stopId: string | null;
};

/** Refusals that answer the command for good; anything else may have committed. */
function isDefinitiveRefusal(error: Error) {
  return (
    error instanceof ApiError &&
    error.status >= 400 &&
    error.status < 500 &&
    error.status !== 408 &&
    error.status !== 429
  );
}

export const driverProgressMutationKey = (userId: string, requestId: string) =>
  [...driverKeys.all(userId), "progress", requestId] as const;

/**
 * Arrival, departure, completion and cancellation for one accepted delivery.
 * Each command carries a durable identity: an uncertain outcome (timeout,
 * network loss, 5xx) keeps it, so trying again replays the original command
 * instead of recording it twice. Once completion or cancellation is
 * confirmed, this phone's recording stops too; a refused command leaves it
 * recording.
 */
export function useDriverProgress(
  userId: string,
  requestId: string,
  onReleased: () => void
) {
  const client = useQueryClient();
  const session = useDriverDecisionSession(userId);

  return useMutation({
    mutationKey: driverProgressMutationKey(userId, requestId),
    mutationFn: async ({ action, stopId }: DriverProgressVariables) => {
      const key: ProgressCommandKey = {
        accountId: userId,
        requestId,
        action,
        stopId,
      };

      const commands = await progressCommandStore();
      const commandId = commands.commandIdFor(key, randomUUID, Date.now());

      try {
        await sendProgressCommand(requestId, key, commandId);
      } catch (error) {
        if (error instanceof Error && isDefinitiveRefusal(error)) {
          commands.resolve(key, commandId);
        }

        throw error;
      }

      commands.resolve(key, commandId);

      if (action === "complete" || action === "cancel") {
        await stopRecordingAfterRelease(userId, requestId);
      }
    },
    onSuccess: async (_, { action }) => {
      // A late answer belongs to the account that sent it; the new session's cache is separate.
      if (!session.ownsSession()) {
        return;
      }

      if (action === "cancel") {
        client.removeQueries({
          queryKey: driverKeys.detail(userId, "deliveries", requestId),
          exact: true,
        });

        onReleased();
      } else {
        await client.invalidateQueries({
          queryKey: driverKeys.detail(userId, "deliveries", requestId),
          exact: true,
        });
      }

      await client.invalidateQueries({ queryKey: driverKeys.lists(userId) });
    },
    onError: (error) => {
      if (!session.ownsSession()) {
        return;
      }

      Toast.show({
        type: "error",
        text1: isDefinitiveRefusal(error)
          ? "Not recorded"
          : "Could not confirm with the server",
        text2: isDefinitiveRefusal(error)
          ? error.message
          : "Check your connection and try again. It will not be recorded twice.",
      });

      // The server's state may have moved on (a broker edit or our own lost success).
      void client.invalidateQueries({
        queryKey: driverKeys.detail(userId, "deliveries", requestId),
        exact: true,
      });
    },
  });
}

async function sendProgressCommand(
  requestId: string,
  { action, stopId }: ProgressCommandKey,
  commandId: string
) {
  const body = { commandId };

  if (action === "arrival" || action === "departure") {
    if (!stopId) {
      throw new Error(`A stop is required to record ${action}.`);
    }

    const options = {
      path: { requestId, stopId },
      body,
      throwOnError: true,
    } as const;

    await (action === "arrival"
      ? DriverDeliveries.arrival(options)
      : DriverDeliveries.departure(options));

    return;
  }

  const options = { path: { requestId }, body, throwOnError: true } as const;

  await (action === "complete"
    ? DriverDeliveries.complete(options)
    : DriverDeliveries.cancel(options));
}

/**
 * The server already closed the session; stopping here ends native collection.
 * The confirmed command must not fail because of it, so failures are logged.
 */
async function stopRecordingAfterRelease(userId: string, requestId: string) {
  try {
    await stopOwnTracking(userId, requestId);
  } catch (error) {
    logger.warn("Could not stop recording after the delivery ended", error);
  }
}
