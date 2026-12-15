import { useDialogState } from "@/components/app/use-dialog-state";

import type { DeliveryDetail } from "../../deliveries.types";
import { SendDriverRequestDialog } from "../../driver-request/send-driver-request-dialog";
import { DuplicateDeliveryDialog } from "../../duplicate-delivery/duplicate-delivery-dialog";
import { EditDetailsDialog } from "../../edit-details/edit-details-dialog";
import type { EditDetailsSection } from "../../edit-details/edit-details-sections";
import { DeliveryLifecycleDialog } from "../../lifecycle/delivery-lifecycle-dialog";
import type { DelayNotice } from "../../notify-customer/delay-notice";
import { NotifyCustomerDialog } from "../../notify-customer/notify-customer-dialog";
import { ShareTrackingDialog } from "../../share-tracking/share-tracking-dialog";

/** The one load-level dialog open at a time, with what it needs. */
export type LoadDialog =
  | { kind: "edit_details"; section: EditDetailsSection }
  | { kind: "duplicate" }
  | { kind: "send_request" }
  | { kind: "share_tracking" }
  | { kind: "notify_customer"; notice: DelayNotice }
  | { kind: "complete" }
  | { kind: "cancel" };

/**
 * The load's dialogs behind one state, so the header, its menu and the facts
 * panel open the same editor; a modal never stacks on another.
 */
export function useLoadDialogs() {
  return useDialogState<LoadDialog>();
}

export type LoadDialogs = ReturnType<typeof useLoadDialogs>;

type LoadDialogsViewProps = {
  dialogs: LoadDialogs;
  delivery: DeliveryDetail;
  organizationId: string;
  canCreateDeliveries: boolean;
  isFetching: boolean;
  needsFreshDetail: boolean;
};

/** Renders every load dialog; only the one in `dialogs` is open. */
export function LoadDialogsView({
  dialogs,
  delivery,
  organizationId,
  canCreateDeliveries,
  isFetching,
  needsFreshDetail,
}: LoadDialogsViewProps) {
  const { payload } = dialogs;

  const openAs = (kind: LoadDialog["kind"]) =>
    dialogs.open && payload?.kind === kind;

  const closeOn = (open: boolean) => {
    if (!open) {
      dialogs.hide();
    }
  };

  const lifecycleAction =
    payload?.kind === "complete" || payload?.kind === "cancel"
      ? payload.kind
      : null;

  return (
    <>
      {delivery.allowedActions.includes("edit") ? (
        <EditDetailsDialog
          delivery={delivery}
          onOpenChange={closeOn}
          open={openAs("edit_details")}
          // Kept while the dialog closes, so its title does not change.
          section={payload?.kind === "edit_details" ? payload.section : "load"}
        />
      ) : null}
      {canCreateDeliveries ? (
        <DuplicateDeliveryDialog
          onOpenChange={closeOn}
          open={openAs("duplicate")}
          organizationId={organizationId}
          source={delivery}
        />
      ) : null}
      <SendDriverRequestDialog
        delivery={delivery}
        onOpenChange={closeOn}
        onOpenChangeComplete={dialogs.handleTransitionComplete}
        open={openAs("send_request")}
      />
      <ShareTrackingDialog
        delivery={delivery}
        onOpenChange={closeOn}
        open={openAs("share_tracking")}
      />
      <NotifyCustomerDialog
        delivery={delivery}
        // Kept while the dialog closes, so its form does not empty first.
        notice={payload?.kind === "notify_customer" ? payload.notice : null}
        onOpenChange={closeOn}
        open={openAs("notify_customer")}
      />
      <DeliveryLifecycleDialog
        action={lifecycleAction}
        delivery={delivery}
        isFetching={isFetching}
        needsFreshDetail={needsFreshDetail}
        onClose={() => dialogs.hide()}
        onClosed={() => dialogs.handleTransitionComplete(false)}
        open={openAs("complete") || openAs("cancel")}
      />
    </>
  );
}
