import { useMutation, useQueryClient } from "@tanstack/react-query";
import Toast from "react-native-toast-message";

import { driverKeys } from "../driver.keys";
import { useDriverDecisionSession } from "../request-decision/use-driver-decision-session";
import { startTracking } from "../tracking/tracking-runtime";
import { stopOwnTracking } from "./stop-own-tracking";

/**
 * Start delivery (the first start), pause and resume recording. Starting needs
 * the network and opens a server session; pausing works offline.
 */
export function useTrackingControl(userId: string, requestId: string) {
  const client = useQueryClient();
  const session = useDriverDecisionSession(userId);

  return useMutation({
    mutationKey: [...driverKeys.all(userId), "tracking", requestId],
    mutationFn: async (intent: "start" | "pause") => {
      await (intent === "start"
        ? startTracking(requestId)
        : stopOwnTracking(userId, requestId));
    },
    onSuccess: async () => {
      if (!session.ownsSession()) {
        return;
      }

      // Starting sets the assignment's start time and tracking summary.
      await client.invalidateQueries({
        queryKey: driverKeys.detail(userId, "deliveries", requestId),
        exact: true,
      });

      await client.invalidateQueries({ queryKey: driverKeys.lists(userId) });
    },
    onError: (error, intent) => {
      if (!session.ownsSession()) {
        return;
      }

      Toast.show({
        type: "error",
        text1:
          intent === "start"
            ? "Recording did not start"
            : "Recording did not stop",
        text2: error.message,
      });
    },
  });
}
