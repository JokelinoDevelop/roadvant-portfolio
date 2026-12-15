import { CarrierDrivers } from "@roadvant/api-client";
import type { CreateCarrierDriverDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { carriersKeys } from "../../carriers.queries";

type CreateCarrierDriverVariables = {
  carrierId: string;
  body: CreateCarrierDriverDto;
};

/**
 * Adds a driver to a carrier's address book, from the carrier page or after
 * a driver request went to a new email. A taken email is a 409.
 */
export function useCreateCarrierDriver(organizationId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: async ({ carrierId, body }: CreateCarrierDriverVariables) => {
      const { data } = await CarrierDrivers.create({
        path: { carrierId },
        body,
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (driver) => {
      // The directory shows each carrier's driver count.
      await Promise.all([
        client.invalidateQueries({
          queryKey: carriersKeys.drivers(organizationId, driver.carrierId),
        }),
        client.invalidateQueries({
          queryKey: carriersKeys.lists(organizationId),
        }),
      ]);

      toast.success(`${driver.name} saved to the carrier's drivers.`);
    },
  });
}
