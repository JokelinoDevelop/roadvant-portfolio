import { OrganizationInvitations } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { teamKeys } from "../team.queries";

type CancelInvitationVariables = {
  email: string;
  invitationId: string;
};

export function useCancelInvitation(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ invitationId }: CancelInvitationVariables) => {
      await OrganizationInvitations.cancel({
        path: { invitationId },
        throwOnError: true,
      });
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (_, { email }) => {
      await queryClient.invalidateQueries({
        queryKey: teamKeys.invitationList(organizationId),
      });

      toast.success(`Invitation to ${email} canceled.`);
    },
  });
}
