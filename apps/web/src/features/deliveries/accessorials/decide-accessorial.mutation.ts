import { Accessorials } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { carriersKeys } from "../../carriers/carriers.queries";
import { customersKeys } from "../../customers/customers.queries";
import { deliveriesKeys } from "../deliveries.queries";
import { accessorialsKeys } from "./accessorials.queries";

/** Billing settles a receivable with the customer; marking paid settles a payable with the carrier. */
export type AccessorialDecision = "approve" | "waive" | "bill" | "mark_paid";

type DecideAccessorialVariables = {
  accessorialId: string;
  decision: AccessorialDecision;
};

const SUCCESS_MESSAGES: Record<AccessorialDecision, string> = {
  approve: "Charge approved",
  waive: "Charge waived",
  bill: "Charge marked billed",
  mark_paid: "Charge marked paid",
};

/**
 * Approve, waive, mark billed or mark paid one of a delivery's charges.
 * Approving customer detention on a load with a carrier also creates the
 * carrier's pending charge, which the refetch below picks up.
 */
export function useDecideAccessorial(
  organizationId: string,
  deliveryId: string
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: accessorialsKeys.decisions(organizationId, deliveryId),
    mutationFn: async ({
      accessorialId,
      decision,
    }: DecideAccessorialVariables) => {
      const path = { deliveryId, accessorialId };
      const options = { path, body: {}, throwOnError: true } as const;

      const request = {
        approve: Accessorials.approve,
        waive: Accessorials.waive,
        bill: Accessorials.bill,
        mark_paid: Accessorials.markPaid,
      }[decision];

      const { data } = await request(options);

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async (_charge, { decision }) => {
      toast.success(SUCCESS_MESSAGES[decision]);

      await queryClient.invalidateQueries({
        queryKey: accessorialsKeys.delivery(organizationId, deliveryId),
      });

      // Decisions write activity and change the Needs attention reasons.
      await queryClient.invalidateQueries({
        queryKey: deliveriesKeys.organizationLists(organizationId),
      });

      await queryClient.invalidateQueries({
        queryKey: deliveriesKeys.activityPages(organizationId, deliveryId),
      });

      // Carrier performance counts approved detention.
      await queryClient.invalidateQueries({
        queryKey: carriersKeys.details(organizationId),
      });

      // Customer performance counts approved detention.
      await queryClient.invalidateQueries({
        queryKey: customersKeys.details(organizationId),
      });
    },
  });
}
