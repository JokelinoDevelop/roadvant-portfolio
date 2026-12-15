import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { authKeys } from "@/features/auth/auth.queries";
import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

type VerifyPhoneInput = {
  phoneNumber: string;
  code: string;
};

/** Verifies the code and stores the number on the signed-in user. */
export function useVerifyPhone() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ phoneNumber, code }: VerifyPhoneInput) => {
      const { data, error } = await authClient.phoneNumber.verify({
        code,
        phoneNumber,
        updatePhoneNumber: true,
      });

      if (error) {
        throw toAuthError(error, "That code didn't work. Try again.");
      }

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      toast.success("Phone number verified");
      await queryClient.invalidateQueries({ queryKey: authKeys.session() });
    },
  });
}
