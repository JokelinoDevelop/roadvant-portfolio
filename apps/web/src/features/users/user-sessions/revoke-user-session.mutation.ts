import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

import { userSessionsKeys } from "./user-sessions.queries";

type UseRevokeUserSessionProps = {
  sessionToken: string;
};

export function useRevokeUserSession(userId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ sessionToken }: UseRevokeUserSessionProps) => {
      const { error } = await authClient.admin.revokeUserSession({
        sessionToken,
      });

      if (error) {
        throw toAuthError(error, "Failed to revoke the session.");
      }
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: userSessionsKeys.list(userId),
      });

      toast.success("Session revoked.");
    },
  });
}
