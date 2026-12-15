import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { authKeys } from "@/features/auth/auth.queries";
import { organizationsKeys } from "@/features/organizations/organizations.queries";
import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

export async function acceptInvitation(invitationId: string) {
  const { data, error } = await authClient.organization.acceptInvitation({
    invitationId,
  });

  if (error) {
    throw toAuthError(error, "Failed to accept the invitation.");
  }

  return data;
}

export function useAcceptInvitation() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ invitationId }: { invitationId: string }) =>
      acceptInvitation(invitationId),
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: authKeys.session() }),
        queryClient.invalidateQueries({
          queryKey: organizationsKeys.loggedInUserOrganizations(),
        }),
      ]);

      toast.success("Invitation accepted.");
      await navigate({ to: "/dashboard" });
    },
  });
}
