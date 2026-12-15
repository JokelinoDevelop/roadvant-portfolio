import {
  Ban,
  CircleCheck,
  Copy,
  Download,
  MailWarning,
  Pencil,
  Share2,
  UserRoundPlus,
} from "lucide-react";
import { useCallback, useMemo } from "react";

import { useCommandMenuActions } from "@/components/app/command-menu";
import type { CommandMenuAction } from "@/components/app/command-menu";
import { MoreMenuTrigger } from "@/components/app/more-menu-trigger";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
} from "@/components/ui/dropdown-menu";
import { useHotkey } from "@/hooks/use-hotkey";

import type { DeliveryDetail } from "../../deliveries.types";
import { useDownloadDocumentsArchive } from "../../documents/download-archive/download-documents-archive.mutation";
import { useLifecycleBlocked } from "../../lifecycle/use-lifecycle-blocked";
import type { DelayNotice } from "../../notify-customer/delay-notice";
import type { LoadDialogs } from "./load-dialogs";

type LoadMoreMenuProps = {
  delivery: DeliveryDetail;
  dialogs: LoadDialogs;
  canCreateDeliveries: boolean;
  canShareTracking: boolean;
  /** The stop running late, so the customer may need telling; null otherwise. */
  delayNotice: DelayNotice | null;
  isFetching: boolean;
  needsFreshDetail: boolean;
};

/**
 * What the load can do besides its next step, behind a labelled "More" on
 * the header: edit and duplicate (also on E and D), another driver,
 * sharing tracking and telling the customer, the paperwork, then complete
 * and cancel last.
 */
export function LoadMoreMenu(props: LoadMoreMenuProps) {
  const { delivery, dialogs, canCreateDeliveries } = props;
  const { show } = dialogs;
  const canEdit = delivery.allowedActions.includes("edit");

  const editDetails = useCallback(
    () => show({ kind: "edit_details", section: "load" }),
    [show]
  );

  const duplicate = useCallback(() => show({ kind: "duplicate" }), [show]);

  useHotkey("e", editDetails, { enabled: canEdit && !dialogs.open });

  useHotkey("d", duplicate, {
    enabled: canCreateDeliveries && !dialogs.open,
  });

  const commandActions = useMemo<CommandMenuAction[]>(
    () =>
      canCreateDeliveries
        ? [
            {
              icon: <Copy />,
              id: `${delivery.id}:duplicate`,
              label: `Duplicate · ${delivery.loadNumber}`,
              onSelect: duplicate,
            },
          ]
        : [],
    [canCreateDeliveries, delivery.id, delivery.loadNumber, duplicate]
  );

  useCommandMenuActions(commandActions);

  return (
    <DropdownMenu>
      <MoreMenuTrigger aria-label="More load actions" />
      <DropdownMenuContent align="end" className="w-64">
        <LoadGroup {...props} />
        <DropdownMenuSeparator />
        <SharingGroup {...props} />
        <LifecycleGroup {...props} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The load itself: its details, a copy, who drives it. */
function LoadGroup({
  delivery,
  dialogs,
  canCreateDeliveries,
}: LoadMoreMenuProps) {
  const { allowedActions } = delivery;

  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Load actions</DropdownMenuLabel>
      {allowedActions.includes("edit") ? (
        <DropdownMenuItem
          onClick={() =>
            dialogs.show({ kind: "edit_details", section: "load" })
          }
        >
          <Pencil aria-hidden="true" />
          Edit load details
          <DropdownMenuShortcut aria-hidden="true">E</DropdownMenuShortcut>
        </DropdownMenuItem>
      ) : null}
      {canCreateDeliveries ? (
        <DropdownMenuItem onClick={() => dialogs.show({ kind: "duplicate" })}>
          <Copy aria-hidden="true" />
          Duplicate load
          <DropdownMenuShortcut aria-hidden="true">D</DropdownMenuShortcut>
        </DropdownMenuItem>
      ) : null}
      {allowedActions.includes("send_request") ? (
        <DropdownMenuItem
          onClick={() => dialogs.show({ kind: "send_request" })}
        >
          <UserRoundPlus aria-hidden="true" />
          {delivery.currentRequest ? "Change driver" : "Assign driver"}
        </DropdownMenuItem>
      ) : null}
    </DropdownMenuGroup>
  );
}

/** Telling the customer, and the paperwork. */
function SharingGroup({
  delivery,
  dialogs,
  canShareTracking,
  delayNotice,
}: LoadMoreMenuProps) {
  const archive = useDownloadDocumentsArchive(delivery.id, delivery.loadNumber);

  return (
    <DropdownMenuGroup>
      {canShareTracking && delayNotice ? (
        <DropdownMenuItem
          onClick={() =>
            dialogs.show({ kind: "notify_customer", notice: delayNotice })
          }
        >
          <MailWarning aria-hidden="true" />
          Notify customer of a delay
        </DropdownMenuItem>
      ) : null}
      {/* A draft has no driver yet, so there is nothing to follow. */}
      {canShareTracking && delivery.status !== "draft" ? (
        <DropdownMenuItem
          onClick={() => dialogs.show({ kind: "share_tracking" })}
        >
          <Share2 aria-hidden="true" />
          Share tracking
        </DropdownMenuItem>
      ) : null}
      <DropdownMenuItem
        disabled={archive.isPending}
        onClick={() => archive.mutate()}
      >
        <Download aria-hidden="true" />
        Download all documents
      </DropdownMenuItem>
    </DropdownMenuGroup>
  );
}

/** Complete and cancel, last; held while the load refreshes or writes. */
function LifecycleGroup({
  delivery,
  dialogs,
  isFetching,
  needsFreshDetail,
}: LoadMoreMenuProps) {
  const { allowedActions } = delivery;

  const blocked = useLifecycleBlocked(delivery, isFetching, needsFreshDetail);
  const canComplete = allowedActions.includes("complete");
  const canCancel = allowedActions.includes("cancel");

  if (!(canComplete || canCancel)) {
    return null;
  }

  return (
    <>
      <DropdownMenuSeparator />
      {canComplete ? (
        <DropdownMenuItem
          disabled={blocked}
          onClick={() => dialogs.show({ kind: "complete" })}
        >
          <CircleCheck aria-hidden="true" />
          Complete load
        </DropdownMenuItem>
      ) : null}
      {canCancel ? (
        <DropdownMenuItem
          disabled={blocked}
          onClick={() => dialogs.show({ kind: "cancel" })}
          variant="destructive"
        >
          <Ban aria-hidden="true" />
          Cancel load
        </DropdownMenuItem>
      ) : null}
    </>
  );
}
