import { Carriers } from "@roadvant/api-client";
import type { CreateCarrierDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { setupGuideKeys } from "@/features/onboarding/setup-guide/setup-guide.queries";

import { carriersKeys } from "../carriers.queries";

export function useCreateCarrier(organizationId: string) {
  const client = useQueryClient();

  return useMutation({
    mutationKey: carriersKeys.writes(organizationId),
    mutationFn: async (variables: CreateCarrierDto) => {
      const { data } = await Carriers.create({
        body: variables,
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: (carrier) => {
      // Selection and the detail page can use the saved record immediately.
      client.setQueryData(
        carriersKeys.detail(organizationId, carrier.id),
        carrier
      );

      void client.invalidateQueries({
        queryKey: carriersKeys.lists(organizationId),
      });

      // The setup guide ticks this step from the organization's records.
      void client.invalidateQueries({
        queryKey: setupGuideKeys.progress(organizationId),
      });

      toast.success("Carrier created.");
    },
  });
}
