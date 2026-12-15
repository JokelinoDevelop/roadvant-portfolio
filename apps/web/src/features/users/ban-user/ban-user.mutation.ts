import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

import { userSessionsKeys } from "../user-sessions/user-sessions.queries";
import { usersKeys } from "../users.queries";

type UseBanUserProps = {
  banExpiresIn?: number;
  banReason?: string;
  name: string;
  userId: string;
};

export function useBanUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      userId,
      banReason,
      banExpiresIn,
    }: UseBanUserProps) => {
      const body: Parameters<typeof authClient.admin.banUser>[0] = { userId };

      if (banReason) {
        body.banReason = banReason;
      }

      if (banExpiresIn) {
        body.banExpiresIn = banExpiresIn;
      }

      const { error } = await authClient.admin.banUser(body);

      if (error) {
        throw toAuthError(error, "Failed to ban the user.");
      }
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (_data, { name, userId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: usersKeys.all }),
        // A ban signs the user out, so their devices list is stale too.
        queryClient.invalidateQueries({
          queryKey: userSessionsKeys.list(userId),
        }),
      ]);

      toast.success(`${name} has been banned.`);
    },
  });
}
