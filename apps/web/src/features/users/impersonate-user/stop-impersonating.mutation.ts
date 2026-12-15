import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

export function useStopImpersonating() {
  return useMutation({
    mutationFn: async () => {
      const { error } = await authClient.admin.stopImpersonating();

      if (error) {
        throw toAuthError(error, "Failed to stop impersonating.");
      }
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: () => {
      // Better Auth restores the admin's own session cookie. Reload into a
      // protected route so every auth surface reflects the admin again.
      window.location.href = "/dashboard";
    },
  });
}
