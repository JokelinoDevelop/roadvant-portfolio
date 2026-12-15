import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

export function useSendPhoneCode() {
  return useMutation({
    mutationFn: async (phoneNumber: string) => {
      const { data, error } = await authClient.phoneNumber.sendOtp({
        phoneNumber,
      });

      if (error) {
        throw toAuthError(error, "Couldn't send a code to that number.");
      }

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
