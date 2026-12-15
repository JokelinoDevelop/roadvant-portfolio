import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";

import { toVerificationError } from "./verification-error";

/** Emails a new 6-digit verification code, replacing any earlier one. */
export function useSendVerificationCode() {
  return useMutation({
    mutationFn: async (email: string) => {
      const { error } = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
      });

      if (error) {
        throw toVerificationError(
          error,
          "We couldn’t send a code. Please try again."
        );
      }
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
