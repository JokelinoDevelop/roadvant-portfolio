import {
  onlineManager,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import { driverKeys } from "@/features/driver/driver.keys";
import { authClient } from "@/lib/auth-client";

function requireConnection() {
  if (!onlineManager.isOnline()) {
    throw new Error("You're offline. Reconnect and try again.");
  }
}

function verificationError(
  error: { status: number; message?: string },
  fallback: string
) {
  return new Error(
    error.status === 429
      ? "Too many attempts. Wait a minute before trying again."
      : (error.message ?? fallback)
  );
}

export function useSendVerificationCode(email: string) {
  return useMutation({
    mutationFn: async () => {
      requireConnection();

      const { data, error } = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
      });

      if (error) {
        throw verificationError(
          error,
          "Unable to send a code. Please try again."
        );
      }

      return data;
    },
  });
}

export function useVerifyEmail(userId: string, email: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async (otp: string) => {
      requireConnection();

      const { data, error } = await authClient.emailOtp.verifyEmail({
        email,
        otp,
      });

      if (error) {
        throw verificationError(
          error,
          "Unable to verify this code. Please try again."
        );
      }

      return data;
    },
    onSuccess: async () => {
      await authClient.$store.atoms.session
        .get()
        .refetch({ query: { disableCookieCache: true } });

      await client.invalidateQueries({ queryKey: driverKeys.all(userId) });
    },
  });
}
