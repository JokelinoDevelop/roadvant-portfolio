import { useIsMutating } from "@tanstack/react-query";

import { AlertDialog } from "@/components/ui/alert-dialog";

import { deliveriesKeys } from "../deliveries.queries";
import type { DeliveryDetail } from "../deliveries.types";
import { DeliveryLifecycleConfirmation } from "./delivery-lifecycle-confirmation";
import { useDeliveryLifecycle } from "./delivery-lifecycle.mutation";
import type { DeliveryLifecycleAction } from "./delivery-lifecycle.mutation";

type DeliveryLifecycleDialogProps = {
  delivery: DeliveryDetail;
  /** What is being confirmed; kept through the closing transition. */
  action: DeliveryLifecycleAction | null;
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
  isFetching: boolean;
  needsFreshDetail: boolean;
};

/**
 * Confirms completing or cancelling the delivery before it runs. Writes are
 * held while the delivery refreshes or another write to it is pending, and
 * the dialog stays open until the write settles.
 */
export function DeliveryLifecycleDialog({
  delivery,
  action,
  open,
  onClose,
  onClosed,
  isFetching,
  needsFreshDetail,
}: DeliveryLifecycleDialogProps) {
  const mutation = useDeliveryLifecycle(delivery.organizationId, delivery.id);

  const pendingWrites = useIsMutating({
    mutationKey: deliveriesKeys.detail(delivery.organizationId, delivery.id),
  });

  const disabled =
    isFetching || pendingWrites > 0 || mutation.isPending || needsFreshDetail;

  function confirm() {
    if (action && !disabled && delivery.allowedActions.includes(action)) {
      mutation.mutate(action, { onSuccess: onClose });
    }
  }

  return (
    <AlertDialog
      onOpenChange={(next) => {
        if (!(next || mutation.isPending)) {
          onClose();
        }
      }}
      onOpenChangeComplete={(next) => {
        if (!next) {
          // The next confirmation starts without this one's error.
          mutation.reset();
          onClosed();
        }
      }}
      open={open}
    >
      {action ? (
        <DeliveryLifecycleConfirmation
          action={action}
          delivery={delivery}
          disabled={disabled}
          error={mutation.error}
          isPending={mutation.isPending}
          needsFreshDetail={needsFreshDetail}
          onConfirm={confirm}
        />
      ) : null}
    </AlertDialog>
  );
}
