import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

type useForgotPasswordProps = {
  email: string;
};

export function useForgotPassword() {
  return useMutation({
    mutationFn: async ({ email }: useForgotPasswordProps) => {
      const { data, error } = await authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      });

      if (error) {
        throw toAuthError(error, "Failed to send the reset email.");
      }

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: (data) => {
      toast.success(data?.message);
    },
  });
}
