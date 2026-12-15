import { onlineManager, useMutation } from "@tanstack/react-query";

import { authClient } from "@/lib/auth-client";

/** E.164, matching the API's validator: "+" then 8–15 digits, no leading 0. */
export const E164_PHONE_NUMBER = /^\+[1-9]\d{7,14}$/u;

function requireConnection() {
  if (!onlineManager.isOnline()) {
    throw new Error("You're offline. Reconnect and try again.");
  }
}

function phoneError(
  error: { status: number; message?: string },
  fallback: string
) {
  return new Error(
    error.status === 429
      ? "Too many attempts. Wait a minute before trying again."
      : (error.message ?? fallback)
  );
}

export function useSendPhoneCode() {
  return useMutation({
    mutationFn: async (phoneNumber: string) => {
      requireConnection();

      const { data, error } = await authClient.phoneNumber.sendOtp({
        phoneNumber,
      });

      if (error) {
        throw phoneError(error, "Unable to send a code. Please try again.");
      }

      return data;
    },
  });
}

type VerifyPhoneInput = { phoneNumber: string; code: string };

/** Verifies the code and stores the number on the signed-in driver. */
export function useVerifyPhone() {
  return useMutation({
    mutationFn: async ({ phoneNumber, code }: VerifyPhoneInput) => {
      requireConnection();

      const { data, error } = await authClient.phoneNumber.verify({
        code,
        phoneNumber,
        updatePhoneNumber: true,
      });

      if (error) {
        throw phoneError(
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
    },
  });
}
