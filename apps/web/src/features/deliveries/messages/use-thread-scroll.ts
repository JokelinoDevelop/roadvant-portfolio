import { useCallback, useRef, useState } from "react";
import type { UIEvent } from "react";

import type { DeliveryMessage } from "./messages.types";

/** Within this distance of the end, new messages keep the view at the end. */
const NEAR_END_PX = 120;

/**
 * Keeps the thread at its newest message as it grows, unless the reader has
 * scrolled up; then it stays put and counts the other side's messages that
 * arrived since, for the "new messages" pill.
 *
 * `messages` is oldest first; `growth` changes whenever the end grows
 * (a new message, an own message joining the outbox). Render the end marker
 * with `key={endKey}` and `ref={endRef}`: it remounts as the end grows,
 * which is when it brings itself into view.
 */
export function useThreadScroll(messages: DeliveryMessage[], growth: string) {
  const endNode = useRef<HTMLDivElement | null>(null);

  // The newest message when the reader left the end; null while following.
  const [scrolledAway, setScrolledAway] = useState<{
    newestId: string | undefined;
  } | null>(null);

  const following = scrolledAway === null;
  const newestId = messages.at(-1)?.id;

  const endRef = useCallback(
    (node: HTMLDivElement | null) => {
      endNode.current = node;

      if (node && following) {
        node.scrollIntoView({ block: "end" });
      }
    },
    [following]
  );

  const handleScroll = useCallback(
    (event: UIEvent<HTMLElement>) => {
      const container = event.currentTarget;

      const nearEnd =
        container.scrollHeight - container.scrollTop - container.clientHeight <
        NEAR_END_PX;

      setScrolledAway((current) => {
        if (nearEnd) {
          return null;
        }

        return current ?? { newestId };
      });
    },
    [newestId]
  );

  const handleJumpToEnd = useCallback(() => {
    endNode.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    setScrolledAway(null);
  }, []);

  const arrivedSince = scrolledAway
    ? messages.slice(
        messages.findIndex(({ id }) => id === scrolledAway.newestId) + 1
      )
    : [];

  return {
    endKey: growth,
    endRef,
    /** Follow the end again, as after sending. */
    follow: () => setScrolledAway(null),
    handleJumpToEnd,
    handleScroll,
    newMessageCount: arrivedSince.filter(({ sentByMe }) => !sentByMe).length,
  };
}
