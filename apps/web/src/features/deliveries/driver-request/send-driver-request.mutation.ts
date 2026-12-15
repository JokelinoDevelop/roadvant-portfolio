import { BrokerDriverRequests } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { setupGuideKeys } from "@/features/onboarding/setup-guide/setup-guide.queries";
import { rosterDriversKeys } from "@/features/roster-drivers/roster-drivers.queries";

import { deliveriesKeys } from "../deliveries.queries";
import type { DriverRequestValues } from "./send-driver-request-form.options";
import {
  driverRequestSchema,
  expiryFromChoice,
} from "./send-driver-request-form.options";

export function useSendDriverRequest(
  organizationId: string,
  deliveryId: string
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [
      ...deliveriesKeys.detail(organizationId, deliveryId),
      "request",
    ],
    mutationFn: async (values: DriverRequestValues) => {
      const { rosterDriverId, email, expiry } =
        driverRequestSchema.parse(values);

      const expiresAt = expiryFromChoice(expiry, new Date());

      // A roster driver is put on the load outright; anyone else is asked,
      // and the offer can expire.
      const { data } = await BrokerDriverRequests.sendDriverRequest({
        path: { id: deliveryId },
        body: rosterDriverId
          ? { rosterDriverId, expiresAt: null }
          : { email, expiresAt },
        throwOnError: true,
      });

      return data;
    },
    onSuccess: async ({ request }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          exact: true,
          queryKey: deliveriesKeys.detail(organizationId, deliveryId),
        }),
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.organizationLists(organizationId),
        }),
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.activityPages(organizationId, deliveryId),
        }),
        // The setup guide ticks this step from the organization's records.
        queryClient.invalidateQueries({
          queryKey: setupGuideKeys.progress(organizationId),
        }),
        // An offer changes the driver's availability.
        queryClient.invalidateQueries({
          queryKey: rosterDriversKeys.organization(organizationId),
        }),
      ]);

      // An own driver has the load already; anyone else still has to accept.
      toast.success(
        request?.state === "accepted"
          ? "Driver assigned."
          : "Request sent. The load is theirs once they accept."
      );
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
