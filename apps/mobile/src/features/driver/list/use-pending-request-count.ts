import { useInfiniteQuery } from "@tanstack/react-query";

import { useSession } from "@/features/auth/hooks/use-session";

import { driverQueries } from "../driver.queries";
import { countExpiringWithinHour } from "./request-expiry";

/**
 * Number of requests awaiting a decision, read from the Requests list cache.
 * It never fetches: the Requests screen owns loading and refresh. Undefined
 * until that list has loaded, or while the email is unverified.
 */
export function usePendingRequestCount() {
  return useRequestInbox().total;
}

/**
 * The Requests list cache, read without fetching: the total awaiting a
 * decision and how many loaded offers lapse within the hour (`now` is the
 * caller's clock). Both undefined until the list has loaded, or while the
 * email is unverified.
 */
export function useRequestInbox(now = new Date()) {
  const { data: session } = useSession();
  const userId = session?.user.id ?? "";

  const { data } = useInfiniteQuery({
    ...driverQueries.list(userId, "requests"),
    enabled: false,
  });

  if (!session?.user.emailVerified || !data) {
    return { total: undefined, expiringWithinHour: undefined };
  }

  return {
    total: data.pages[0]?.meta.total,
    expiringWithinHour: countExpiringWithinHour(
      data.pages.flatMap((page) => page.data),
      now
    ),
  };
}
