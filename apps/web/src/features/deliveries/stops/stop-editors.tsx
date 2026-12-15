import { MAX_STOPS_PER_DELIVERY } from "@roadvant/shared/stop-limits";
import { useIsMutating } from "@tanstack/react-query";

import { AppButton } from "@/components/app/app-button";
import { useDialogState } from "@/components/app/use-dialog-state";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import type {
  DeliveryDetail,
  DeliveryStop,
  StopMilestoneKind,
} from "../deliveries.types";
import { StopDialog } from "./editor/stop-dialog";
import { useMoveStop } from "./move-stop.mutation";
import { StopProgressDialog } from "./progress/stop-progress-dialog";
import { useRemoveStop } from "./remove-stop.mutation";
import {
  getStopDisplayName,
  sortAndNumberStopsByPosition,
} from "./stop-format";
import { stopMutationKeys } from "./stop-mutation-keys";
import { usePendingStopIds } from "./use-pending-stop-ids";
import { useRequestedStopEditor } from "./use-requested-stop-editor";

/**
 * Everything that changes a load's stops, shared by the header's main
 * button and the stops card: the stop editor (add or edit), the arrival and
 * departure dialog, moving and removing. Which stops are writing, and
 * whether a reorder is under way, come from the mutations themselves.
 */
export function useStopEditors(delivery: DeliveryDetail) {
  const editor = useDialogState<{ stop?: DeliveryStop }>();

  const progressEditor = useDialogState<{
    stopId: string;
    type: StopMilestoneKind;
  }>();

  const remover = useDialogState<{ number: number; stop: DeliveryStop }>();
  const move = useMoveStop(delivery.organizationId, delivery.id);
  const remove = useRemoveStop(delivery.organizationId, delivery.id);

  const pendingStopIds = usePendingStopIds(
    delivery.organizationId,
    delivery.id
  );

  // Reordering changes the meaning of every row's up/down controls.
  const isReordering =
    useIsMutating({
      mutationKey: stopMutationKeys.move(delivery.organizationId, delivery.id),
    }) > 0;

  const canManage = delivery.allowedActions.includes("replace_stops");

  const canRecordProgress = delivery.allowedActions.includes(
    "record_stop_progress"
  );

  useRequestedStopEditor(delivery.stops, canManage, (stop) =>
    editor.show({ stop })
  );

  const editingStopId = editor.open ? (editor.payload?.stop?.id ?? null) : null;

  const progressEditingStopId = progressEditor.open
    ? (progressEditor.payload?.stopId ?? null)
    : null;

  const atStopCap = delivery.stops.length >= MAX_STOPS_PER_DELIVERY;

  return {
    delivery,
    editor,
    progressEditor,
    remover,
    remove,
    canManage,
    canRecordProgress,
    isReordering,
    atStopCap,
    canAddStop: canManage && !atStopCap && pendingStopIds.size === 0,
    /** A row is busy while it writes or its editor is open. */
    isBusy: (stopId: string) =>
      pendingStopIds.has(stopId) ||
      editingStopId === stopId ||
      progressEditingStopId === stopId,
    addStop: () => editor.show({}),
    editStop: (stop: DeliveryStop) => editor.show({ stop }),
    editProgress: (stopId: string, type: StopMilestoneKind) => {
      if (!progressEditor.open) {
        progressEditor.show({ stopId, type });
      }
    },
    moveStop: (stopId: string, direction: "up" | "down") => {
      if (!isReordering) {
        move.mutate({ stopId, body: { direction } });
      }
    },
    removeStop: (stop: DeliveryStop, number: number) =>
      remover.show({ number, stop }),
  };
}

export type StopEditors = ReturnType<typeof useStopEditors>;

type StopEditorDialogsProps = { editors: StopEditors };

/** The dialogs `useStopEditors` opens; render once per page. */
export function StopEditorDialogs({ editors }: StopEditorDialogsProps) {
  const { delivery, editor, progressEditor, remover, remove } = editors;

  const progressTarget = sortAndNumberStopsByPosition(delivery.stops).find(
    ({ stop }) => stop.id === progressEditor.payload?.stopId
  );

  async function confirmRemove() {
    if (!remover.payload || remove.isPending) {
      return;
    }

    try {
      await remove.mutateAsync({ stopId: remover.payload.stop.id });
      remover.hide();
    } catch {
      // The mutation owns the toast. Keep confirmation available for a retry.
    }
  }

  return (
    <>
      <StopDialog
        delivery={delivery}
        hasEditor={editor.payload !== null}
        onClose={() => editor.hide()}
        onClosed={editor.handleTransitionComplete}
        open={editor.open}
        stop={editor.payload?.stop}
      />
      {progressEditor.payload ? (
        <StopProgressDialog
          delivery={delivery}
          key={`${progressEditor.payload.stopId}:${progressEditor.payload.type}`}
          number={progressTarget?.number}
          onClose={() => progressEditor.hide()}
          onClosed={progressEditor.handleTransitionComplete}
          open={progressEditor.open}
          stop={progressTarget?.stop}
          stopId={progressEditor.payload.stopId}
          type={progressEditor.payload.type}
        />
      ) : null}
      <AlertDialog
        onOpenChange={(open) => {
          if (!(open || remove.isPending)) {
            remover.hide();
          }
        }}
        onOpenChangeComplete={remover.handleTransitionComplete}
        open={remover.open}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove stop?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove{" "}
              {remover.payload
                ? getStopDisplayName(
                    remover.payload.stop,
                    remover.payload.number
                  )
                : "this stop"}{" "}
              from this load? The remaining stops will be renumbered.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>
              Cancel
            </AlertDialogCancel>
            <AppButton
              isLoading={remove.isPending}
              onClick={confirmRemove}
              type="button"
              variant="destructive"
            >
              Remove stop
            </AppButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
