import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";

import { toVerificationError } from "./verification-error";

type VerifyEmailInput = { email: string; code: string };

/**
 * Proves the signed-in user owns their email address, then reopens the
 * welcome screen in a new document so it reads the verified session.
 * A wrong or expired code is shown beside the field, not as a toast.
 */
export function useVerifyEmail() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ email, code }: VerifyEmailInput) => {
      const { error } = await authClient.emailOtp.verifyEmail({
        email,
        otp: code,
      });

      if (error) {
        throw toVerificationError(
          error,
          "We couldn’t verify this code. Please try again."
        );
      }
    },
    onSuccess: async () => {
      await queryClient.cancelQueries();
      queryClient.clear();
      toast.success("Email verified.");

      await navigate({ to: "/welcome", reloadDocument: true, replace: true });
    },
  });
}
