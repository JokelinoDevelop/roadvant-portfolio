import { RosterDrivers } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "@/features/deliveries/deliveries.queries";

import { rosterDriversKeys } from "../roster-drivers.queries";

export function useUnarchiveRosterDriver(organizationId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: rosterDriversKeys.writes(organizationId),
    mutationFn: async (variables: { rosterDriverId: string }) => {
      const { data } = await RosterDrivers.unarchive({
        path: { id: variables.rosterDriverId },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (driver) => {
      client.setQueryData(
        rosterDriversKeys.detail(organizationId, driver.id),
        driver
      );

      // Deliveries show whether their driver can still take loads.
      await Promise.all([
        client.invalidateQueries({
          queryKey: rosterDriversKeys.lists(organizationId),
        }),
        client.invalidateQueries({
          queryKey: deliveriesKeys.organizationDetails(organizationId),
        }),
      ]);

      toast.success("Driver unarchived.");
    },
  });
}
