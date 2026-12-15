import { Teams } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { customersKeys } from "@/features/customers/customers.queries";

import { teamsKeys } from "../teams.queries";
import { useAddTeamCustomers } from "./add-team-customers.mutation";

type TeamCustomerInput = { teamId: string; customerId: string; name: string };

/**
 * Takes a customer off a team; its members lose it on their next request. The
 * confirmation offers to put it back.
 */
export function useRemoveTeamCustomer(organizationId: string) {
  const queryClient = useQueryClient();
  const add = useAddTeamCustomers(organizationId);

  return useMutation({
    mutationKey: [...teamsKeys.organization(organizationId), "customer"],
    mutationFn: async ({ teamId, customerId }: TeamCustomerInput) => {
      await Teams.removeCustomer({
        path: { id: teamId, customerId },
        throwOnError: true,
      });
    },
    onError: (error) => toast.error(error.message),
    onSuccess: async (_data, { teamId, customerId, name }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: teamsKeys.organization(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: customersKeys.organization(organizationId),
        }),
      ]);

      toast.success(`${name} removed from the team.`, {
        action: {
          label: "Undo",
          onClick: () =>
            add.mutate({ teamId, customers: [{ customerId, name }] }),
        },
      });
    },
  });
}
