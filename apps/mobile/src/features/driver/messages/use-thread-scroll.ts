import { useCallback, useRef, useState } from "react";
import type {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from "react-native";

import type { DriverMessage } from "./messages.types";

/**
 * Within this distance of the newest message the inverted list follows new
 * ones; further up, `maintainVisibleContentPosition` keeps the reader's place.
 */
export const NEAR_NEWEST_PX = 120;

/**
 * Counts the broker's messages that arrive while the driver is scrolled up,
 * for the "new messages" pill, and brings the newest back on request. The
 * list is inverted, so offset 0 is the newest message. `messages` is oldest
 * first.
 */
export function useThreadScroll<TItem>(messages: DriverMessage[]) {
  const listRef = useRef<FlatList<TItem>>(null);

  // The newest message when the driver scrolled away; null while following.
  const [scrolledAway, setScrolledAway] = useState<{
    newestId: string | undefined;
  } | null>(null);

  const newestId = messages.at(-1)?.id;

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const nearNewest = event.nativeEvent.contentOffset.y < NEAR_NEWEST_PX;

      setScrolledAway((current) => {
        if (nearNewest) {
          return null;
        }

        return current ?? { newestId };
      });
    },
    [newestId]
  );

  const showNewest = useCallback(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
    setScrolledAway(null);
  }, []);

  const arrivedSince = scrolledAway
    ? messages.slice(
        messages.findIndex(({ id }) => id === scrolledAway.newestId) + 1
      )
    : [];

  return {
    handleScroll,
    listRef,
    newMessageCount: arrivedSince.filter(({ sentByMe }) => !sentByMe).length,
    showNewest,
  };
}
