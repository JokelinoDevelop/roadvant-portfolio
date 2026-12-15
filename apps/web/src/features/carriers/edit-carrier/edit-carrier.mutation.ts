import { Carriers } from "@roadvant/api-client";
import type { UpdateCarrierDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { accessorialsKeys } from "@/features/deliveries/accessorials/accessorials.queries";
import { deliveriesKeys } from "@/features/deliveries/deliveries.queries";

import { carriersKeys } from "../carriers.queries";

export function useEditCarrier(organizationId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: carriersKeys.writes(organizationId),
    mutationFn: async (variables: {
      carrierId: string;
      body: UpdateCarrierDto;
    }) => {
      const { data } = await Carriers.update({
        path: { id: variables.carrierId },
        body: variables.body,
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (carrier) => {
      client.setQueryData(
        carriersKeys.detail(organizationId, carrier.id),
        carrier
      );

      // Deliveries show the carrier's name; accessorials show its detention terms.
      await Promise.all([
        client.invalidateQueries({
          queryKey: carriersKeys.lists(organizationId),
        }),
        client.invalidateQueries({
          queryKey: deliveriesKeys.organizationLists(organizationId),
        }),
        client.invalidateQueries({
          queryKey: deliveriesKeys.organizationDetails(organizationId),
        }),
        client.invalidateQueries({
          queryKey: accessorialsKeys.organization(organizationId),
        }),
      ]);

      toast.success("Carrier updated.");
    },
  });
}
