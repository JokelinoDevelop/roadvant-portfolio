import { useState } from "react";

import type { DeliveryMessage } from "./messages.types";

/**
 * Text for a polite live region: the newest message when it came from the
 * other side after the chat opened, so screen readers hear arrivals but not
 * the history loaded on open. `messages` is oldest first; `loaded` is false
 * until the first page arrives.
 */
export function useIncomingAnnouncement(
  messages: DeliveryMessage[],
  loaded: boolean
) {
  const newest = messages.at(-1);
  const [openedAtId, setOpenedAtId] = useState<string | null | undefined>();

  if (loaded && openedAtId === undefined) {
    setOpenedAtId(newest?.id ?? null);
  }

  if (!newest || newest.sentByMe || openedAtId === undefined) {
    return "";
  }

  return newest.id === openedAtId
    ? ""
    : `New message from ${newest.sender.name}: ${newest.body}`;
}
