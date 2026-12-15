import { RosterDrivers } from "@roadvant/api-client";
import type { UpdateRosterDriverDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "@/features/deliveries/deliveries.queries";

import { rosterDriversKeys } from "../roster-drivers.queries";

export function useEditRosterDriver(organizationId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: rosterDriversKeys.writes(organizationId),
    mutationFn: async (variables: {
      rosterDriverId: string;
      body: UpdateRosterDriverDto;
    }) => {
      const { data } = await RosterDrivers.update({
        path: { id: variables.rosterDriverId },
        body: variables.body,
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

      // Deliveries show the driver's name.
      await Promise.all([
        client.invalidateQueries({
          queryKey: rosterDriversKeys.lists(organizationId),
        }),
        client.invalidateQueries({
          queryKey: deliveriesKeys.organizationLists(organizationId),
        }),
        client.invalidateQueries({
          queryKey: deliveriesKeys.organizationDetails(organizationId),
        }),
      ]);

      toast.success("Driver updated.");
    },
  });
}
