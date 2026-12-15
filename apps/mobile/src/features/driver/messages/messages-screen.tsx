import { ApiError } from "@roadvant/api-client";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useEffect, useMemo } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  View,
} from "react-native";

import { FormErrorBanner } from "@/components/form/form-error-banner";
import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useSession } from "@/features/auth/hooks/use-session";
import { useThemeColors } from "@/lib/theme-colors";

import { useNow } from "../appointments/use-now";
import { driverQueries } from "../driver.queries";
import { useMarkMessagesRead } from "./mark-messages-read.mutation";
import { MessagesFooter } from "./messages-footer";
import { MessagesHeader } from "./messages-header";
import { NewMessagesPill } from "./new-messages-pill";
import { ThreadItemView } from "./thread-item-view";
import type { ScreenItem } from "./thread-item-view";
import { toThreadItems } from "./thread-items";
import { useIncomingAnnouncement } from "./use-incoming-announcement";
import { useMessageOutbox } from "./use-message-outbox";
import { NEAR_NEWEST_PX, useThreadScroll } from "./use-thread-scroll";

/** Day labels ("Today") roll over within a minute of midnight. */
const DAY_LABEL_REFRESH_MS = 60_000;

/** The phone's zone: day dividers follow the driver's own calendar. */
const DEVICE_TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

type MessagesScreenProps = { requestId: string };

/**
 * The delivery's chat with the broker, newest message at the bottom. Polls
 * while the screen is in front and marks what the driver sees as read. The
 * header comes from the thread itself, so it stays named after the delivery
 * detail is gone (a cancelled load).
 */
export function MessagesScreen({ requestId }: MessagesScreenProps) {
  const { data: session } = useSession();
  const userId = session?.user.id ?? "";
  const colors = useThemeColors();
  const isFocused = useIsFocused();
  const now = useNow(DAY_LABEL_REFRESH_MS);

  const thread = useInfiniteQuery({
    ...driverQueries.messages(userId, requestId),
    enabled: isFocused && !!userId,
  });

  const outbox = useMessageOutbox(userId, requestId);
  const { mutate: markRead } = useMarkMessagesRead(userId, requestId);

  const isUnavailable =
    thread.error instanceof ApiError && thread.error.status === 404;

  const latestPage = thread.data?.pages[0];
  const newestId = latestPage?.data[0]?.id;
  const context = latestPage?.context;

  // Seeing the newest message reads everything before it.
  useEffect(() => {
    if (isFocused && newestId) {
      markRead(newestId);
    }
  }, [isFocused, newestId, markRead]);

  const messages = useMemo(
    () => (thread.data?.pages.flatMap((page) => page.data) ?? []).toReversed(),
    [thread.data]
  );

  // Newest first, because the list is inverted: index 0 sits at the bottom.
  const items = useMemo<ScreenItem[]>(
    () => [
      ...outbox.messages.toReversed().map((message) => ({
        kind: "outbox" as const,
        key: message.key,
        message,
      })),
      ...toThreadItems(messages, DEVICE_TIME_ZONE, now).toReversed(),
    ],
    [outbox.messages, messages, now]
  );

  const { handleScroll, listRef, newMessageCount, showNewest } =
    useThreadScroll<ScreenItem>(messages);

  const announcement = useIncomingAnnouncement(messages, !!latestPage);

  const { retry: handleRetry, send } = outbox;

  return (
    <SafeAreaView className="bg-surface flex-1">
      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <MessagesHeader context={context} />

        {thread.isPending ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color={colors.mutedForeground} />
          </View>
        ) : null}

        {isUnavailable ? (
          <View className="flex-1 justify-center px-5">
            <EmptyState
              illustration="no-results"
              title="Conversation unavailable"
              message="This load was reassigned or is no longer yours."
            />
          </View>
        ) : null}

        {thread.isError && !thread.data && !isUnavailable ? (
          <View className="flex-1 justify-center gap-y-3 px-5">
            <FormErrorBanner message="Unable to load messages. Check your connection and retry." />
            <Button
              variant="secondary"
              title="Try again"
              onPress={() => {
                void thread.refetch();
              }}
            />
          </View>
        ) : null}

        {latestPage ? (
          <View className="flex-1">
            <FlatList
              ref={listRef}
              inverted
              data={items}
              keyExtractor={(item) => item.key}
              contentContainerClassName="gap-y-1 px-4 py-4"
              keyboardShouldPersistTaps="handled"
              // Keeps a driver who scrolled up in place as messages arrive;
              // near the newest, the list follows them instead.
              maintainVisibleContentPosition={{
                minIndexForVisible: 0,
                autoscrollToTopThreshold: NEAR_NEWEST_PX,
              }}
              onScroll={handleScroll}
              scrollEventThrottle={100}
              onEndReached={() => {
                if (thread.hasNextPage && !thread.isFetchingNextPage) {
                  void thread.fetchNextPage();
                }
              }}
              ListEmptyComponent={
                // Inverted lists flip their children; flip the empty state back.
                <View
                  className="items-center py-10"
                  style={{ transform: [{ scaleY: -1 }] }}
                >
                  <AppText className="text-muted-foreground text-body text-center">
                    No messages yet. Write to the broker about this load.
                  </AppText>
                </View>
              }
              ListFooterComponent={
                thread.isFetchingNextPage ? (
                  <ActivityIndicator color={colors.mutedForeground} />
                ) : null
              }
              renderItem={({ item }) => (
                <ThreadItemView
                  item={item}
                  seenMessageId={latestPage.seenMessageId}
                  canRetry={latestPage.canSend}
                  onRetry={handleRetry}
                />
              )}
            />
            {newMessageCount > 0 ? (
              <NewMessagesPill count={newMessageCount} onJump={showNewest} />
            ) : null}
          </View>
        ) : null}

        <AppText
          accessibilityLiveRegion="polite"
          className="absolute h-px w-px opacity-0"
        >
          {announcement}
        </AppText>

        {latestPage ? (
          <MessagesFooter
            canSend={latestPage.canSend}
            organizationName={latestPage.context.organizationName}
            onSend={(body) => {
              showNewest();
              send(body);
            }}
          />
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
