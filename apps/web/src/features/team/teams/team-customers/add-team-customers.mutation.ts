import { Teams } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { customersKeys } from "@/features/customers/customers.queries";

import { teamsKeys } from "../teams.queries";

type AddTeamCustomersInput = {
  teamId: string;
  customers: { customerId: string; name: string }[];
};

/**
 * Assigns customers to a team, several at once from the picker. Assigning one
 * again changes nothing.
 */
export function useAddTeamCustomers(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...teamsKeys.organization(organizationId), "customer"],
    mutationFn: async ({ teamId, customers }: AddTeamCustomersInput) => {
      await Promise.all(
        customers.map(({ customerId }) =>
          Teams.addCustomer({
            path: { id: teamId, customerId },
            throwOnError: true,
          })
        )
      );
    },
    onError: (error) => toast.error(error.message),
    // Some of several may have been assigned before one failed.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: teamsKeys.organization(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: customersKeys.organization(organizationId),
        }),
      ]),
    onSuccess: (_data, { customers }) => {
      const [only] = customers;

      toast.success(
        customers.length === 1 && only
          ? `${only.name} assigned to the team.`
          : `${customers.length} customers assigned to the team.`
      );
    },
  });
}
