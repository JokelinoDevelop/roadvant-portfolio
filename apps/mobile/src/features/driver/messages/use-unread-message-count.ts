import { useQuery } from "@tanstack/react-query";

import { useSession } from "@/features/auth/hooks/use-session";

import { driverQueries } from "../driver.queries";

/** Unread broker messages on one of the driver's assignments; 0 when all are read. */
export function useUnreadMessageCount(requestId: string) {
  const { data: session } = useSession();
  const userId = session?.user.id ?? "";

  const { data: unreadCount = 0 } = useQuery({
    ...driverQueries.unreadMessages(userId),
    enabled: !!userId,
    select: (counts) => counts.get(requestId) ?? 0,
  });

  return unreadCount;
}
