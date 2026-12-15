import { Teams } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { teamKeys } from "../../team.queries";
import { teamsKeys } from "../teams.queries";
import { useAddTeamMembers } from "./add-team-members.mutation";

type TeamMembershipInput = { teamId: string; userId: string; name: string };

/**
 * Removes a member from a team; their customer access narrows on their next
 * request. The confirmation offers to put them back.
 */
export function useRemoveTeamMember(organizationId: string) {
  const queryClient = useQueryClient();
  const add = useAddTeamMembers(organizationId);

  return useMutation({
    mutationKey: [...teamsKeys.organization(organizationId), "membership"],
    mutationFn: async ({ teamId, userId }: TeamMembershipInput) => {
      await Teams.removeMember({
        path: { id: teamId, userId },
        throwOnError: true,
      });
    },
    onError: (error) => toast.error(error.message),
    onSuccess: async (_data, { teamId, userId, name }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: teamsKeys.organization(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: teamKeys.members(organizationId),
        }),
      ]);

      toast.success(`${name} removed from the team.`, {
        action: {
          label: "Undo",
          onClick: () => add.mutate({ teamId, members: [{ userId, name }] }),
        },
      });
    },
  });
}
