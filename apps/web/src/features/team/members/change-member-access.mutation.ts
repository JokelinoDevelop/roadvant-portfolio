import { MemberAccess } from "@roadvant/api-client";
import type { CustomerAccess } from "@roadvant/shared/teams";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { teamKeys } from "../team.queries";
import { teamsKeys } from "../teams/teams.queries";

type ChangeMemberAccessInput = {
  userId: string;
  access: CustomerAccess;
};

export function useChangeMemberAccess(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ userId, access }: ChangeMemberAccessInput) => {
      const { data } = await MemberAccess.setCustomerAccess({
        path: { userId },
        body: { access },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => toast.error(error.message),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: teamKeys.members(organizationId),
        }),
        // Team pages show each member's access, and the activity log the change.
        queryClient.invalidateQueries({
          queryKey: teamsKeys.organization(organizationId),
        }),
      ]);

      toast.success("Customer access updated.");
    },
  });
}
