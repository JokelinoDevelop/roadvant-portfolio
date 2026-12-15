import { Carriers } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "@/features/deliveries/deliveries.queries";

import { carriersKeys } from "../carriers.queries";

export function useUnarchiveCarrier(organizationId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: carriersKeys.writes(organizationId),
    mutationFn: async (variables: { carrierId: string }) => {
      const { data } = await Carriers.unarchive({
        path: { id: variables.carrierId },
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

      // Deliveries show whether their carrier is still assignable.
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
      ]);

      toast.success("Carrier unarchived.");
    },
  });
}
