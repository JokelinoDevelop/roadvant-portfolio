import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

type useResetPasswordProps = {
  newPassword: string;
  token: string;
};

export function useResetPassword() {
  return useMutation({
    mutationFn: async ({ token, newPassword }: useResetPasswordProps) => {
      const { data, error } = await authClient.resetPassword({
        newPassword,
        token,
      });

      if (error) {
        throw toAuthError(error, "Failed to reset the password.");
      }

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
