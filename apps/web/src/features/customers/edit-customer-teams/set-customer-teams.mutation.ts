import { Customers } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { teamsKeys } from "@/features/team/teams/teams.queries";

import { customersKeys } from "../customers.queries";

type SetCustomerTeamsInput = { customerId: string; teamIds: string[] };

export function useSetCustomerTeams(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ customerId, teamIds }: SetCustomerTeamsInput) => {
      const { data } = await Customers.setTeams({
        path: { id: customerId },
        body: { teamIds },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => toast.error(error.message),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: customersKeys.organization(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: teamsKeys.organization(organizationId),
        }),
      ]);

      toast.success("Customer's teams updated.");
    },
  });
}
