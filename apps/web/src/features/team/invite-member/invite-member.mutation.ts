import { OrganizationInvitations } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { setupGuideKeys } from "@/features/onboarding/setup-guide/setup-guide.queries";
import { useIdempotencyKey } from "@/lib/use-idempotency-key";

import { teamKeys } from "../team.queries";
import type { InviteMemberValues } from "./invite-member-form.options";

export function useInviteMember(organizationId: string) {
  const queryClient = useQueryClient();

  const idempotency = useIdempotencyKey();

  return useMutation({
    mutationFn: async ({
      email,
      role,
      customerAccess,
      teamIds,
    }: InviteMemberValues) => {
      // A manager sees every customer, so no access is sent for one.
      const body =
        role === "manager"
          ? { email, role, teamIds }
          : { email, role, customerAccess, teamIds };

      const { data } = await OrganizationInvitations.create({
        body,
        headers: idempotency.headersFor(body),
        throwOnError: true,
      });

      // Only this submission is done; others in flight keep their keys.
      idempotency.forget(body);

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (invitation) => {
      await queryClient.invalidateQueries({
        queryKey: teamKeys.invitationList(organizationId),
      });

      // The setup guide ticks this step from the organization's records.
      void queryClient.invalidateQueries({
        queryKey: setupGuideKeys.progress(organizationId),
      });

      toast.success(`Invitation sent to ${invitation.email}.`);
    },
  });
}
