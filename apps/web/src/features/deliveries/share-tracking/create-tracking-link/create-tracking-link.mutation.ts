import { TrackingLinks } from "@roadvant/api-client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { deliveriesKeys } from "../../deliveries.queries";
import { trackingLinksKeys } from "../tracking-links.queries";

type CreateTrackingLinkVariables = {
  /** Who the link is for, as the dispatcher will see it in the list. */
  label: string;
  /** Also emails the link to this address. */
  email?: string;
};

/** The longest label the server stores. */
const LABEL_MAX = 100;

export function useCreateTrackingLink(
  organizationId: string,
  deliveryId: string
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [
      ...trackingLinksKeys.list(organizationId, deliveryId),
      "create",
    ],
    mutationFn: async ({ label, email }: CreateTrackingLinkVariables) => {
      const { data } = await TrackingLinks.create({
        path: { deliveryId },
        body: {
          email,
          label: label.trim().slice(0, LABEL_MAX) || undefined,
        },
        throwOnError: true,
      });

      return data;
    },
    onSuccess: async ({ emailStatus }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: trackingLinksKeys.list(organizationId, deliveryId),
        }),
        queryClient.invalidateQueries({
          queryKey: deliveriesKeys.activityPages(organizationId, deliveryId),
        }),
      ]);

      // A link made only to be copied shows up in the list; that is enough.
      if (emailStatus === "sent") {
        toast.success("Tracking link emailed.");
      } else if (emailStatus === "failed") {
        toast.warning(
          "The email could not be sent. Copy the link and send it yourself."
        );
      }
    },
    onError: (error) => {
      toast.error(error.message);
    },
    retry: false,
  });
}
