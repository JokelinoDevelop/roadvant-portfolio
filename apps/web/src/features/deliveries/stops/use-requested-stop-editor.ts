import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";

import type { DeliveryStop } from "../deliveries.types";

/**
 * Opens the stop editor that the URL's one-time `editStop` asks for, as after
 * duplicating a delivery, then drops the request from the URL so a reload or
 * a back navigation does not open it again.
 */
export function useRequestedStopEditor(
  stops: DeliveryStop[],
  canManage: boolean,
  openEditor: (stop: DeliveryStop) => void
) {
  const navigate = useNavigate();

  const requestedStopId = useSearch({
    from: "/_protected/deliveries/$id",
    select: (search) => search.editStop,
  });

  // Reads the latest stops without making their refetches reopen the editor.
  const openRequestedEditor = useEffectEvent((stopId: string) => {
    const stop = stops.find((candidate) => candidate.id === stopId);

    if (stop && canManage) {
      openEditor(stop);
    }

    void navigate({
      replace: true,
      search: (previous) => ({ ...previous, editStop: undefined }),
      to: ".",
    });
  });

  useEffect(() => {
    if (requestedStopId) {
      openRequestedEditor(requestedStopId);
    }
  }, [requestedStopId]);
}
