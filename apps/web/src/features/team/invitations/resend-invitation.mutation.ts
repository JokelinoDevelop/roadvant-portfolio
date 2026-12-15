import { OrganizationInvitations } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useIdempotencyKey } from "@/lib/use-idempotency-key";

import { teamKeys } from "../team.queries";

type ResendInvitationVariables = {
  invitationId: string;
};

export function useResendInvitation(organizationId: string) {
  const queryClient = useQueryClient();

  const idempotency = useIdempotencyKey();

  return useMutation({
    mutationFn: async ({ invitationId }: ResendInvitationVariables) => {
      const { data } = await OrganizationInvitations.resend({
        path: { invitationId },
        headers: idempotency.headersFor({ invitationId }),
        throwOnError: true,
      });

      // Only this submission is done; others in flight keep their keys.
      idempotency.forget({ invitationId });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (invitation) => {
      await queryClient.invalidateQueries({
        queryKey: teamKeys.invitationList(organizationId),
      });

      toast.success(`Invitation resent to ${invitation.email}.`);
    },
  });
}
