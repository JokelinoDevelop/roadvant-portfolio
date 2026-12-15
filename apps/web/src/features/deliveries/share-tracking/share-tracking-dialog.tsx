import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { customersQueries } from "@/features/customers/customers.queries";

import type { DeliveryDetail } from "../deliveries.types";
import { useCreateTrackingLink } from "./create-tracking-link/create-tracking-link.mutation";
import { EmailTrackingLinkForm } from "./create-tracking-link/email-tracking-link-form";
import { TrackingLinkList } from "./tracking-link-list";
import { trackingLinksQueries } from "./tracking-links.queries";

type ShareTrackingDialogProps = {
  delivery: DeliveryDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** Shares the load's live status through a public link, one per recipient. */
export function ShareTrackingDialog({
  delivery,
  open,
  onOpenChange,
}: ShareTrackingDialogProps) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share tracking</DialogTitle>
          <DialogDescription>
            Anyone with the link can follow this load without signing in.
          </DialogDescription>
        </DialogHeader>
        <ShareTrackingContent delivery={delivery} />
      </DialogContent>
    </Dialog>
  );
}

type ShareTrackingContentProps = { delivery: DeliveryDetail };

/** Lives inside the dialog content, so each opening starts fresh. */
function ShareTrackingContent({ delivery }: ShareTrackingContentProps) {
  const { organizationId, id: deliveryId, customer } = delivery;

  const links = useQuery(trackingLinksQueries.list(organizationId, deliveryId));
  const create = useCreateTrackingLink(organizationId, deliveryId);

  // Suggestions only: emailing works without them while they load or fail.
  const { data: customerDetail } = useQuery(
    customersQueries.detail(organizationId, customer.id)
  );

  const { data: contacts = [] } = useQuery(
    customersQueries.contacts(organizationId, customer.id)
  );

  const createForCustomer = () => create.mutate({ label: customer.name });

  // A load nobody follows yet gets the customer's link as the dialog opens,
  // ready to copy. Decided once, on the first list to arrive: turning the
  // last link off afterwards must leave none.
  const settled = links.isSuccess && !links.isFetching;
  const noLinks = settled && links.data.data.length === 0;
  const decided = useRef(false);

  useEffect(() => {
    if (settled && !decided.current) {
      decided.current = true;

      if (noLinks) {
        createForCustomer();
      }
    }
  });

  if (links.isPending || (noLinks && create.isPending)) {
    return <Skeleton className="h-28 w-full" />;
  }

  if (links.isError) {
    return (
      <p className="text-destructive text-sm" role="alert">
        Couldn&apos;t load this load&apos;s links.{" "}
        <Button
          onClick={() => links.refetch()}
          size="xs"
          type="button"
          variant="link"
        >
          Try again
        </Button>
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {links.data.data.length === 0 ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <p className="text-subtle-foreground text-sm">
            Nobody outside your company can follow this load right now.
          </p>
          <Button
            disabled={create.isPending}
            onClick={createForCustomer}
            size="sm"
            type="button"
          >
            <Plus aria-hidden="true" />
            New link
          </Button>
        </div>
      ) : (
        <TrackingLinkList
          deliveryId={deliveryId}
          links={links.data.data}
          organizationId={organizationId}
        />
      )}
      <EmailTrackingLinkForm
        defaultEmail={customerDetail?.email ?? ""}
        deliveryId={deliveryId}
        organizationId={organizationId}
        suggestedContacts={contacts}
      />
    </div>
  );
}
