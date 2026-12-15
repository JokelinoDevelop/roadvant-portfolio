import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

import { usersKeys } from "../users.queries";

type UseUnbanUserProps = {
  name: string;
  userId: string;
};

export function useUnbanUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ userId }: UseUnbanUserProps) => {
      const { error } = await authClient.admin.unbanUser({ userId });

      if (error) {
        throw toAuthError(error, "Failed to unban the user.");
      }
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (_data, { name }) => {
      await queryClient.invalidateQueries({ queryKey: usersKeys.all });

      toast.success(`${name} has been unbanned.`);
    },
  });
}
