import { useInfiniteQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { useEffect, useMemo } from "react";

import { DataTableError } from "@/components/table/data-table-error";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { useNow } from "@/hooks/use-now";

import { useMarkMessagesRead } from "./mark-messages-read/mark-messages-read.mutation";
import { MessageBubble, OutboxBubble } from "./message-bubble";
import { MessageComposer } from "./message-composer";
import { messagesQueries } from "./messages.queries";
import { NewMessagesPill } from "./new-messages-pill";
import type { MessageOutbox } from "./send-message/use-message-outbox";
import { toThreadItems } from "./thread-items";
import { useIncomingAnnouncement } from "./use-incoming-announcement";
import { useThreadScroll } from "./use-thread-scroll";

/** Day labels ("Today") roll over within a minute of midnight. */
const DAY_LABEL_REFRESH_MS = 60_000;

type DeliveryChatProps = {
  organizationId: string;
  deliveryId: string;
  outbox: MessageOutbox;
};

/**
 * The delivery's chat with its driver, oldest message at the top. Mounted
 * only while the chat is open, which is what keeps it polling and marking
 * new messages read.
 */
export function DeliveryChat({
  organizationId,
  deliveryId,
  outbox,
}: DeliveryChatProps) {
  const timeZone = useOrganizationTimeZone();
  const now = useNow(DAY_LABEL_REFRESH_MS);

  const thread = useInfiniteQuery(
    messagesQueries.thread(organizationId, deliveryId)
  );

  const { mutate: markRead } = useMarkMessagesRead(organizationId, deliveryId);

  const latestPage = thread.data?.pages[0];
  const newestId = latestPage?.data[0]?.id;

  const messages = useMemo(
    () => (thread.data?.pages.flatMap((page) => page.data) ?? []).toReversed(),
    [thread.data]
  );

  // `now` is only missing while hydrating, which the chat never renders in.
  const items = useMemo(
    () =>
      now === null ? [] : toThreadItems(messages, timeZone, new Date(now)),
    [messages, timeZone, now]
  );

  const {
    endKey,
    endRef,
    follow,
    handleJumpToEnd,
    handleScroll,
    newMessageCount,
  } = useThreadScroll(messages, `${newestId}:${outbox.messages.length}`);

  const { messages: outboxMessages, retry: handleRetry, send } = outbox;

  const announcement = useIncomingAnnouncement(messages, !!latestPage);

  // Seeing the newest message reads everything before it.
  useEffect(() => {
    if (newestId) {
      markRead(newestId);
    }
  }, [newestId, markRead]);

  const driverName = latestPage?.context.driverName;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          className="min-h-0 flex-1 overflow-y-auto px-4"
          onScroll={handleScroll}
        >
          {thread.hasNextPage ? (
            <div className="flex justify-center py-2">
              <Button
                disabled={thread.isFetchingNextPage}
                onClick={() => thread.fetchNextPage()}
                size="sm"
                variant="ghost"
              >
                {thread.isFetchingNextPage ? "Loading…" : "Load older messages"}
              </Button>
            </div>
          ) : null}

          {thread.isPending ? (
            <div aria-label="Loading messages" className="grid gap-3 py-2">
              <Skeleton className="h-12 w-3/4" />
              <Skeleton className="h-12 w-2/3 justify-self-end" />
            </div>
          ) : null}

          {thread.isError && !thread.data ? (
            <DataTableError
              description="Check your connection and try loading the messages again."
              error={thread.error}
              onRetry={() => {
                thread.refetch();
              }}
              title="Couldn't load messages"
            />
          ) : null}

          {latestPage &&
          messages.length === 0 &&
          outboxMessages.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              {latestPage.canSend
                ? "No messages yet. Messages reach the driver in their app."
                : "No messages were sent on this load."}
            </p>
          ) : null}

          <ol aria-label="Messages" className="grid gap-1 py-2">
            {items.map((item) =>
              item.kind === "day" ? (
                <li
                  className="text-subtle-foreground mt-3 text-center text-xs font-medium"
                  key={item.key}
                >
                  {item.label}
                </li>
              ) : (
                <MessageBubble
                  endsGroup={item.endsGroup}
                  key={item.key}
                  message={item.message}
                  seen={item.message.id === latestPage?.seenMessageId}
                  startsGroup={item.startsGroup}
                />
              )
            )}
            {outboxMessages.map((message) => (
              <OutboxBubble
                canRetry={latestPage?.canSend ?? false}
                key={message.key}
                message={message}
                onRetry={handleRetry}
              />
            ))}
          </ol>
          <div aria-hidden="true" key={endKey} ref={endRef} />
        </div>

        {newMessageCount > 0 ? (
          <NewMessagesPill count={newMessageCount} onJump={handleJumpToEnd} />
        ) : null}
      </div>

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {latestPage?.canSend ? (
        <div className="border-t p-4">
          <MessageComposer
            onSend={(body) => {
              follow();
              send(body);
            }}
            placeholder={
              driverName
                ? `Message ${driverName.split(" ")[0]}`
                : "Write a message"
            }
          />
        </div>
      ) : null}

      {latestPage && !latestPage.canSend ? (
        <div className="bg-muted text-muted-foreground flex items-center justify-center gap-1.5 border-t px-4 py-2 text-xs">
          <Lock aria-hidden="true" className="size-3.5" />
          Closed load · read-only
        </div>
      ) : null}
    </div>
  );
}
