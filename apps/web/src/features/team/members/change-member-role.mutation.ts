import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { authKeys } from "@/features/auth/auth.queries";
import { organizationsKeys } from "@/features/organizations/organizations.queries";
import { authClient } from "@/lib/better-auth/auth-client";
import { toAuthError } from "@/lib/better-auth/to-auth-error";

import { teamKeys } from "../team.queries";
import type { TeamMemberRole } from "../team.types";

type ChangeMemberRoleInput = {
  memberId: string;
  organizationId: string;
  role: TeamMemberRole;
};

export function useChangeMemberRole() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: ChangeMemberRoleInput) => {
      const { data, error } =
        await authClient.organization.updateMemberRole(input);

      if (error) {
        throw toAuthError(error, "Failed to change member role.");
      }

      return data;
    },
    onError: (error) => toast.error(error.message),
    onSuccess: async (_data, { organizationId }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: teamKeys.members(organizationId),
        }),
        queryClient.invalidateQueries({ queryKey: organizationsKeys.all }),
        queryClient.invalidateQueries({ queryKey: authKeys.session() }),
      ]);

      toast.success("Member role updated.");
    },
  });
}
