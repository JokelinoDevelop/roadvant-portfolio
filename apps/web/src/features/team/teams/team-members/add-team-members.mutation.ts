import { Teams } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { teamKeys } from "../../team.queries";
import { teamsKeys } from "../teams.queries";

type AddTeamMembersInput = {
  teamId: string;
  members: { userId: string; name: string }[];
};

/**
 * Adds members to a team, several at once from the picker. Adding someone
 * already on it changes nothing.
 */
export function useAddTeamMembers(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...teamsKeys.organization(organizationId), "membership"],
    mutationFn: async ({ teamId, members }: AddTeamMembersInput) => {
      await Promise.all(
        members.map(({ userId }) =>
          Teams.addMember({ path: { id: teamId, userId }, throwOnError: true })
        )
      );
    },
    onError: (error) => toast.error(error.message),
    // Some of several may have been added before one failed.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: teamsKeys.organization(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: teamKeys.members(organizationId),
        }),
      ]),
    onSuccess: (_data, { members }) => {
      const [only] = members;

      toast.success(
        members.length === 1 && only
          ? `${only.name} added to the team.`
          : `${members.length} members added to the team.`
      );
    },
  });
}
