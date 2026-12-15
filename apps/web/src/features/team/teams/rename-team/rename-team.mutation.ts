import { Teams } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { customersKeys } from "@/features/customers/customers.queries";

import { teamKeys } from "../../team.queries";
import { teamsKeys } from "../teams.queries";

type RenameTeamInput = { teamId: string; name: string };

export function useRenameTeam(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ teamId, name }: RenameTeamInput) => {
      const { data } = await Teams.rename({
        path: { id: teamId },
        body: { name },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => toast.error(error.message),
    onSuccess: async () => {
      // Customers and members name their teams.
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

      toast.success("Team renamed.");
    },
  });
}
