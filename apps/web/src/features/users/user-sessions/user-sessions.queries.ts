import { queryOptions } from "@tanstack/react-query";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

export const userSessionsKeys = {
  all: ["user-sessions"] as const,

  list: (userId: string) => [...userSessionsKeys.all, userId] as const,
};

export const userSessionsQueries = {
  /** The devices a user is signed in on right now. */
  list: (userId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data, error } = await authClient.admin.listUserSessions({
          userId,
        });

        if (error) {
          throw toAuthError(error, "Failed to load sessions.");
        }

        // The API keeps a session's row until it is cleaned up, so one past
        // its expiry is no longer a place the user is signed in.
        const loadedAt = Date.now();

        return data.sessions.filter(
          (session) => new Date(session.expiresAt).getTime() > loadedAt
        );
      },
      queryKey: userSessionsKeys.list(userId),
      staleTime: 30 * 1000, // milliseconds
    }),
};
