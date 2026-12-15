import { CarrierDrivers } from "@roadvant/api-client";
import type { UpdateCarrierDriverDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { carriersKeys } from "../../carriers.queries";

export function useEditCarrierDriver(
  organizationId: string,
  carrierId: string
) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: carriersKeys.driverWrites(organizationId, carrierId),
    mutationFn: async (variables: {
      driverId: string;
      body: UpdateCarrierDriverDto;
    }) => {
      const { data } = await CarrierDrivers.update({
        path: { carrierId, driverId: variables.driverId },
        body: variables.body,
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: carriersKeys.drivers(organizationId, carrierId),
      });

      toast.success("Driver updated.");
    },
  });
}
