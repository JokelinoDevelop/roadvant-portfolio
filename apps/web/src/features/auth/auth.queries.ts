import { ApiError, PublicInvitations } from "@roadvant/api-client";
import { queryOptions } from "@tanstack/react-query";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

export const authKeys = {
  all: ["auth"] as const,
  session: () => [...authKeys.all, "session"] as const,
  invitation: (invitationId: string) =>
    [...authKeys.all, "invitation", invitationId] as const,
  publicInvitation: (invitationId: string) =>
    [...authKeys.all, "public-invitation", invitationId] as const,
};

const BAD_REQUEST = 400;
const NOT_FOUND = 404;

export const authQueries = {
  session: () =>
    queryOptions({
      queryFn: () => authClient.getSession(),
      queryKey: authKeys.session(),
      staleTime: 5 * 60 * 1000, // 5 min
    }),
  /**
   * The invitation as its recipient sees it. Better Auth answers only for the
   * signed-in invitee. A refusal (wrong account, expired or used invitation)
   * is an answer to show, not a failure: it resolves as `refused` with the
   * API's message, so the server render and the hydrated page agree, and it
   * is not retried. Network and server failures still throw.
   */
  invitation: (invitationId: string) =>
    queryOptions({
      queryFn: async () => {
        const { data, error } = await authClient.organization.getInvitation({
          query: { id: invitationId },
        });

        if (error) {
          const authError = toAuthError(
            error,
            "This invitation could not be loaded."
          );

          if (authError.status >= 400 && authError.status < 500) {
            return { message: authError.message, outcome: "refused" } as const;
          }

          throw authError;
        }

        return { invitation: data, outcome: "found" } as const;
      },
      queryKey: authKeys.invitation(invitationId),
    }),
  /**
   * The invitation as someone who has not signed in sees it: the company, the
   * invited address and whether that address has an account. An invitation
   * that is used, canceled, expired or was never issued (a malformed id
   * included) is an answer to show, so it resolves as `gone` and is not
   * retried. Network and server failures still throw.
   */
  publicInvitation: (invitationId: string) =>
    queryOptions({
      queryFn: async () => {
        try {
          const { data } = await PublicInvitations.get({
            path: { invitationId },
            throwOnError: true,
          });

          return { invitation: data, outcome: "found" } as const;
        } catch (error) {
          if (
            error instanceof ApiError &&
            (error.status === NOT_FOUND || error.status === BAD_REQUEST)
          ) {
            return { outcome: "gone" } as const;
          }

          throw error;
        }
      },
      queryKey: authKeys.publicInvitation(invitationId),
    }),
};
