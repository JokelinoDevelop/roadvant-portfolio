import { Teams } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { customersKeys } from "@/features/customers/customers.queries";

import { teamKeys } from "../../team.queries";
import { teamsKeys } from "../teams.queries";

export function useDeleteTeam(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (teamId: string) => {
      await Teams.delete({ path: { id: teamId }, throwOnError: true });
    },
    onError: (error) => toast.error(error.message),
    onSuccess: async (_data, teamId) => {
      queryClient.removeQueries({
        queryKey: teamsKeys.detail(organizationId, teamId),
      });

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: teamsKeys.organization(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: customersKeys.organization(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: teamKeys.members(organizationId),
        }),
      ]);

      toast.success("Team deleted.");
    },
  });
}
