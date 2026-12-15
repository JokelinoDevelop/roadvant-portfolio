import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

export function useSignOut() {
  const queryClient = useQueryClient();

  const navigate = useNavigate();

  return useMutation({
    mutationFn: async () => {
      const { error } = await authClient.signOut();

      if (error) {
        throw toAuthError(error, "Failed to sign out.");
      }
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      await queryClient.cancelQueries();
      queryClient.clear();
      toast.success("You have signed out successfully!");
      // A new document owns the next account’s router and cache. Late
      // callbacks can only reach this departing document’s QueryClient.
      await navigate({ to: "/", reloadDocument: true, replace: true });
    },
  });
}
