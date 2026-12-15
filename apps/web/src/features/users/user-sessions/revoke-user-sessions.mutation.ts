import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

import { userSessionsKeys } from "./user-sessions.queries";

type UseRevokeUserSessionsProps = {
  name: string;
  userId: string;
};

export function useRevokeUserSessions() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ userId }: UseRevokeUserSessionsProps) => {
      const { error } = await authClient.admin.revokeUserSessions({ userId });

      if (error) {
        throw toAuthError(error, "Failed to revoke the sessions.");
      }
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (_data, { userId, name }) => {
      await queryClient.invalidateQueries({
        queryKey: userSessionsKeys.list(userId),
      });

      toast.success(`Signed ${name} out of all sessions.`);
    },
  });
}
