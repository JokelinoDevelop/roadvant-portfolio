import { CarrierDrivers } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { carriersKeys } from "../../carriers.queries";

export function useUnarchiveCarrierDriver(
  organizationId: string,
  carrierId: string
) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: carriersKeys.driverWrites(organizationId, carrierId),
    mutationFn: async (variables: { driverId: string }) => {
      const { data } = await CarrierDrivers.unarchive({
        path: { carrierId, driverId: variables.driverId },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (driver) => {
      // The directory shows each carrier's count of current drivers.
      await Promise.all([
        client.invalidateQueries({
          queryKey: carriersKeys.drivers(organizationId, carrierId),
        }),
        client.invalidateQueries({
          queryKey: carriersKeys.lists(organizationId),
        }),
      ]);

      toast.success(`${driver.name} restored.`);
    },
  });
}
