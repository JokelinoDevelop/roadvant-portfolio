import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

type UseImpersonateUserProps = {
  userId: string;
};

export function useImpersonateUser() {
  return useMutation({
    mutationFn: async ({ userId }: UseImpersonateUserProps) => {
      const { error } = await authClient.admin.impersonateUser({ userId });

      if (error) {
        throw toAuthError(error, "Failed to impersonate the user.");
      }
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: () => {
      // Impersonation swaps the session cookie for the target user's. A full
      // reload into a protected route re-bootstraps every auth surface (router
      // context, session query, banner) with the new identity — a client-side
      // navigation would leave them reading the stale admin session.
      window.location.href = "/dashboard";
    },
  });
}
