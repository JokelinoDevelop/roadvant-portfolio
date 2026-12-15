import { CustomerNotices } from "@roadvant/api-client";
import type { SendCustomerNoticeDto } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useIdempotencyKey } from "@/lib/use-idempotency-key";

import { deliveriesKeys } from "../deliveries.queries";
import { trackingLinksKeys } from "../share-tracking/tracking-links.queries";

/**
 * Emails the customer that the load runs late, with the live ETA. A repeat of
 * the same send (after a timeout) replays the first one instead of mailing
 * twice. Addresses the mail server refused are named in a warning.
 */
export function useNotifyCustomer(organizationId: string, deliveryId: string) {
  const queryClient = useQueryClient();
  const idempotency = useIdempotencyKey();

  return useMutation({
    mutationFn: async (body: SendCustomerNoticeDto) => {
      const { data } = await CustomerNotices.send({
        path: { id: deliveryId },
        body,
        headers: idempotency.headersFor(body),
        throwOnError: true,
      });

      idempotency.forget(body);

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: async ({ notice, failedRecipients }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          exact: true,
          queryKey: deliveriesKeys.detail(organizationId, deliveryId),
        }),
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.activityPages(organizationId, deliveryId),
        }),
        queryClient.invalidateQueries({
          queryKey: trackingLinksKeys.list(organizationId, deliveryId),
        }),
      ]);

      toast.success(`Delay notice sent to ${notice.recipients.join(", ")}.`);

      if (failedRecipients.length > 0) {
        toast.warning(
          `It could not be delivered to ${failedRecipients.join(", ")}.`
        );
      }
    },
  });
}
