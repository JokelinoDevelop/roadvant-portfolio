import { ApiError, Stops } from "@roadvant/api-client";
import type { SetMilestoneDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { accessorialsKeys } from "../../accessorials/accessorials.queries";
import { deliveriesKeys } from "../../deliveries.queries";
import type { DeliveryDetail, StopMilestoneKind } from "../../deliveries.types";
import { trackingKeys } from "../../tracking/tracking.queries";
import { stopMutationKeys } from "../stop-mutation-keys";

type SetStopMilestoneInput = {
  stopId: string;
  type: StopMilestoneKind;
  body: SetMilestoneDto;
};

export function useSetStopMilestone(organizationId: string, id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: stopMutationKeys.milestone(organizationId, id),
    // Serialize full-delivery responses, including writes targeting different stops.
    scope: { id: JSON.stringify(stopMutationKeys.all(organizationId, id)) },

    mutationFn: async ({ stopId, type, body }: SetStopMilestoneInput) => {
      const { data } = await Stops.setMilestone({
        path: { id, stopId, type },
        body,
        throwOnError: true,
      });

      return data;
    },

    onMutate: ({ stopId, type }) => {
      const previous = queryClient.getQueryData<DeliveryDetail>(
        deliveriesKeys.detail(organizationId, id)
      );

      const stop = previous?.stops.find((candidate) => candidate.id === stopId);

      return {
        wasRecorded: Boolean(
          stop && stop[type === "arrival" ? "arrivedAt" : "departedAt"]
        ),
      };
    },
    onSuccess: async (delivery, { type, body }, previous) => {
      const queryKey = deliveriesKeys.detail(organizationId, id);

      await queryClient.cancelQueries({ exact: true, queryKey });

      queryClient.setQueryData<DeliveryDetail>(queryKey, (current) =>
        current &&
        Date.parse(current.updatedAt) > Date.parse(delivery.updatedAt)
          ? current
          : delivery
      );

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.organizationLists(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.activityPages(organizationId, id),
        }),
        // The trip summary shows stop arrivals, departures and punctuality.
        queryClient.invalidateQueries({
          queryKey: trackingKeys.tripSummary(organizationId, id),
        }),
        // Detention is recalculated from the stop's taps.
        queryClient.invalidateQueries({
          queryKey: accessorialsKeys.delivery(organizationId, id),
        }),
      ]);

      const label = type === "arrival" ? "Arrival" : "Departure";

      let action = "recorded";

      if (body.value === null) {
        action = "cleared";
      } else if (previous?.wasRecorded) {
        action = "corrected";
      }

      toast.success(`${label} ${action}.`);
    },
    onError: async (error) => {
      toast.error(error.message);

      if (error instanceof ApiError && [403, 404, 409].includes(error.status)) {
        await queryClient.invalidateQueries({
          exact: true,
          queryKey: deliveriesKeys.detail(organizationId, id),
        });

        await queryClient.invalidateQueries({
          queryKey: deliveriesKeys.activityPages(organizationId, id),
        });
      }
    },
    retry: false,
  });
}
