import { ApiError, DriverRequests } from "@roadvant/api-client";
import {
  onlineManager,
  useIsMutating,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useRef, useState, useSyncExternalStore } from "react";

import { driverKeys } from "../driver.keys";
import { driverQueries } from "../driver.queries";
import type {
  DriverDecision,
  DriverDecisionResult,
  DriverDecisionRecovery,
} from "./driver-decision-state";
import { useDriverDecisionSession } from "./use-driver-decision-session";

export function useDriverDecision(
  userId: string,
  requestId: string,
  onResolved: (state: DriverDecisionResult) => void
) {
  const client = useQueryClient();

  const session = useDriverDecisionSession(userId);

  const [recovery, setRecovery] = useState<DriverDecisionRecovery>({
    status: "ready",
  });

  // These synchronous guards also cover confirmations before React renders the next state.
  const submissionLocked = useRef(false);
  const statusCheckInFlight = useRef(false);

  function updateRecovery(next: DriverDecisionRecovery) {
    submissionLocked.current = next.status !== "ready";
    setRecovery(next);
  }

  const online = useSyncExternalStore(
    onlineManager.subscribe,
    () => onlineManager.isOnline(),
    () => onlineManager.isOnline()
  );

  const mutationKey = [...driverKeys.all(userId), "decision", requestId];
  const pending = useIsMutating({ mutationKey, exact: true }) > 0;
  const detailKey = driverKeys.detail(userId, "requests", requestId);

  async function fetchCurrentRequest() {
    // Do not reuse a read that started before the decision or its ambiguous response.
    await client.cancelQueries({ queryKey: detailKey, exact: true });

    return client.fetchQuery({
      ...driverQueries.detail(userId, "requests", requestId),
      staleTime: 0,
      retry: false,
      networkMode: "always",
    });
  }

  async function refreshDriverLists() {
    await client.invalidateQueries({
      queryKey: driverKeys.lists(userId),
      refetchType: "none",
    });

    // List refresh failures belong to the lists, not to an already committed decision.
    void client.refetchQueries({
      queryKey: driverKeys.lists(userId),
      type: "active",
    });
  }

  async function completeDecision(state: DriverDecisionResult) {
    if (!session.ownsSession()) {
      return;
    }

    submissionLocked.current = true;
    await client.cancelQueries({ queryKey: detailKey, exact: true });

    if (!session.ownsSession()) {
      return;
    }

    // Confirmed server state must never leave an actionable cached request behind.
    client.setQueryData(
      detailKey,
      (old: Awaited<ReturnType<typeof fetchCurrentRequest>> | undefined) =>
        old
          ? {
              ...old,
              state,
              delivery: {
                ...old.delivery,
                status:
                  state === "accepted" && old.state === "pending"
                    ? "active"
                    : old.delivery.status,
              },
            }
          : undefined
    );

    await client.invalidateQueries({
      queryKey: detailKey,
      exact: true,
      refetchType: "none",
    });

    await client.invalidateQueries({
      queryKey: driverKeys.detail(userId, "deliveries", requestId),
      exact: true,
      refetchType: "none",
    });

    await refreshDriverLists();

    if (session.isActive()) {
      updateRecovery({ status: "resolved" });
      onResolved(state);
    }
  }

  async function markRequestUnavailable(
    message = "This request is no longer available."
  ) {
    submissionLocked.current = true;
    await client.cancelQueries({ queryKey: detailKey, exact: true });

    if (!session.ownsSession()) {
      return;
    }

    client.removeQueries({ queryKey: detailKey, exact: true });

    if (session.isActive()) {
      updateRecovery({ message, status: "unavailable" });
    }

    await refreshDriverLists();
  }

  async function checkStatus() {
    if (
      !session.isActive() ||
      !onlineManager.isOnline() ||
      statusCheckInFlight.current
    ) {
      return;
    }

    statusCheckInFlight.current = true;

    updateRecovery({
      status: "checking",
      message: "Checking the current request status.",
    });

    try {
      const detail = await fetchCurrentRequest();

      if (!session.isActive()) {
        return;
      }

      if (detail.state === "accepted") {
        await completeDecision("accepted");

        return;
      }

      if (
        detail.state !== "pending" ||
        detail.delivery.status !== "awaiting_driver"
      ) {
        await markRequestUnavailable();

        return;
      }

      updateRecovery({
        message:
          "The request may have changed. Status refreshed; review it before choosing again.",
        status: "ready",
      });
    } catch (error) {
      if (!session.isActive()) {
        return;
      }

      if (error instanceof ApiError && error.status === 404) {
        await markRequestUnavailable();

        return;
      }

      updateRecovery({
        message:
          "Unable to confirm the request status. Reconnect and check again before deciding.",
        status: "needs-check",
      });
    } finally {
      statusCheckInFlight.current = false;
    }
  }

  const mutation = useMutation({
    mutationKey,
    retry: false,
    networkMode: "always",
    mutationFn: async (decision: DriverDecision) => {
      if (!session.canSubmit()) {
        throw new Error("Reconnect and verify your account before deciding.");
      }

      const detail = await fetchCurrentRequest();

      if (!session.canSubmit()) {
        throw new Error(
          "Your session or connection changed. Check the request again."
        );
      }

      if (detail.state === "accepted") {
        return { state: "accepted" as const };
      }

      if (
        detail.state !== "pending" ||
        detail.delivery.status !== "awaiting_driver"
      ) {
        throw new ApiError("Request unavailable", 404);
      }

      const options = { path: { requestId }, throwOnError: true as const };

      const { data } =
        decision === "accept"
          ? await DriverRequests.accept(options)
          : await DriverRequests.decline(options);

      return data;
    },
    onSuccess: async (data) => {
      await completeDecision(data.state);
    },
    onError: async (error) => {
      if (!session.ownsSession()) {
        return;
      }

      submissionLocked.current = true;

      if (error instanceof ApiError && error.status === 404) {
        await markRequestUnavailable();

        return;
      }

      // The offer lapsed before the decision reached the server; nothing was recorded.
      if (error instanceof ApiError && error.status === 410) {
        await markRequestUnavailable(
          "This request expired. Ask the broker to send a new one."
        );

        return;
      }

      // The server may have committed even when this screen has gone away.
      await client.invalidateQueries({
        queryKey: detailKey,
        exact: true,
        refetchType: "none",
      });

      await refreshDriverLists();

      if (!session.isActive()) {
        return;
      }

      const conflict = error instanceof ApiError && error.status === 409;

      updateRecovery({
        message: conflict
          ? "This request changed. Checking its current status."
          : "We couldn't confirm your decision. Check the request status before trying again.",
        status: "needs-check",
      });

      if (conflict) {
        await checkStatus();
      }
    },
  });

  async function submit(decision: DriverDecision) {
    if (
      submissionLocked.current ||
      statusCheckInFlight.current ||
      client.isMutating({ mutationKey, exact: true })
    ) {
      return;
    }

    if (!session.canSubmit()) {
      if (session.isActive()) {
        updateRecovery({
          message: "Reconnect and verify your account before deciding.",
          status: "ready",
        });
      }

      return;
    }

    updateRecovery({ status: "ready" });

    try {
      await mutation.mutateAsync(decision);
    } catch {
      // The mutation owns recovery; never replay a decision automatically.
    }
  }

  return {
    submit,
    checkStatus,
    isPending: pending,
    isDisabled:
      pending || !online || recovery.status !== "ready" || mutation.isSuccess,
    isChecking: recovery.status === "checking",
    isOffline: !online,
    message: recovery.message,
    needsCheck:
      recovery.status === "needs-check" || recovery.status === "checking",
    isUnavailable: recovery.status === "unavailable",
    isResolved: recovery.status === "resolved" || mutation.isSuccess,
  };
}
