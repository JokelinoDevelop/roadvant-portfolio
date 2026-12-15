import { Accessorials } from "@roadvant/api-client";
import type { AdjustAccessorialDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "../../deliveries.queries";
import { accessorialsKeys } from "../accessorials.queries";

type AdjustAccessorialVariables = {
  accessorialId: string;
  body: AdjustAccessorialDto;
};

/** Change a charge's billable minutes or amount, with the reason. */
export function useAdjustAccessorial(
  organizationId: string,
  deliveryId: string
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: accessorialsKeys.decisions(organizationId, deliveryId),
    mutationFn: async ({ accessorialId, body }: AdjustAccessorialVariables) => {
      const { data } = await Accessorials.adjust({
        path: { deliveryId, accessorialId },
        body,
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async () => {
      toast.success("Charge adjusted");

      await queryClient.invalidateQueries({
        queryKey: accessorialsKeys.delivery(organizationId, deliveryId),
      });

      await queryClient.invalidateQueries({
        queryKey: deliveriesKeys.activityPages(organizationId, deliveryId),
      });
    },
  });
}
