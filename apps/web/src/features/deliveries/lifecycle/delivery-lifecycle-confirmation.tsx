import {
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import type { DeliveryDetail } from "../deliveries.types";
import type { DeliveryLifecycleAction } from "./delivery-lifecycle.mutation";

type DeliveryLifecycleConfirmationProps = {
  delivery: DeliveryDetail;
  action: DeliveryLifecycleAction;
  disabled: boolean;
  isPending: boolean;
  needsFreshDetail: boolean;
  error: Error | null;
  onConfirm: () => void;
};

export function DeliveryLifecycleConfirmation({
  delivery,
  action,
  disabled,
  isPending,
  needsFreshDetail,
  error,
  onConfirm,
}: DeliveryLifecycleConfirmationProps) {
  const isComplete = action === "complete";

  const label = isComplete ? "Complete load" : "Cancel load";

  const pendingLabel = isComplete ? "Completing…" : "Cancelling…";

  const actionUnavailable = !delivery.allowedActions.includes(action);

  const request = delivery.currentRequest;

  const revokesRequest =
    request?.state === "pending" ||
    (!isComplete && request?.state === "accepted");

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{label}?</AlertDialogTitle>
        <AlertDialogDescription>
          {isComplete
            ? `Mark ${delivery.loadNumber} as completed?`
            : `Cancel ${delivery.loadNumber}?`}{" "}
          This action is final. The load&apos;s details, stops and progress will
          become read-only.
          {revokesRequest
            ? ` The ${request.state} driver request will also be revoked.`
            : null}
        </AlertDialogDescription>
      </AlertDialogHeader>
      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {error.message}
        </p>
      ) : null}
      {actionUnavailable || needsFreshDetail ? (
        <p className="text-muted-foreground text-sm">
          {needsFreshDetail
            ? "Refresh this load before trying again."
            : "This action is no longer available. Close this confirmation and review the updated delivery."}
        </p>
      ) : null}
      <AlertDialogFooter>
        <AlertDialogCancel disabled={isPending}>Keep load</AlertDialogCancel>
        <AlertDialogAction
          disabled={disabled || actionUnavailable}
          onClick={onConfirm}
          variant={isComplete ? "default" : "destructive"}
        >
          {isPending ? pendingLabel : label}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}
