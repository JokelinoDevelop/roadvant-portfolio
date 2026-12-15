import { ArrowRight } from "lucide-react";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";

import type { DeliveryStop, StopMilestoneKind } from "../../deliveries.types";
import { getStopDisplayName } from "../stop-format";
import { formatStopProgressTimestamp } from "../stop-time";

type ProgressClearControlProps = {
  canClear: boolean;
  currentStop: DeliveryStop;
  formattedCurrent: string;
  isPending: boolean;
  onClear: () => void;
  type: StopMilestoneKind;
};

function ProgressClearControl({
  canClear,
  currentStop,
  formattedCurrent,
  isPending,
  onClear,
  type,
}: ProgressClearControlProps) {
  const [open, setOpen] = useState(false);
  const title = type === "arrival" ? "Arrival" : "Departure";

  return (
    <>
      <Button
        disabled={!canClear || isPending}
        onClick={() => setOpen(true)}
        type="button"
        variant="destructive"
      >
        Clear timestamp
      </Button>
      <AlertDialog
        onOpenChange={(nextOpen) => {
          if (!nextOpen && isPending) {
            return;
          }

          setOpen(nextOpen);
        }}
        open={open}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear {type} timestamp?</AlertDialogTitle>
            <AlertDialogDescription>
              Clear {type} for {getStopDisplayName(currentStop)}? Current value:{" "}
              {formattedCurrent}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={!canClear || isPending}
              onClick={(event) => {
                event.preventDefault();
                onClear();
              }}
              type="button"
              variant="destructive"
            >
              Clear {title.toLowerCase()}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

type ProgressEditorActionsProps = {
  canClear: boolean;
  canEdit: boolean;
  currentStop: DeliveryStop | undefined;
  hasChanged: boolean;
  isPending: boolean;
  selectedValue: string | null;
  isNow: boolean;
  type: StopMilestoneKind;
  validationError: string | null;
  onCancel: () => void;
  onClear: () => void;
};

export function ProgressEditorActions({
  canClear,
  canEdit,
  currentStop,
  hasChanged,
  isPending,
  selectedValue,
  isNow,
  type,
  validationError,
  onCancel,
  onClear,
}: ProgressEditorActionsProps) {
  let submitLabel = `Record ${type}`;

  if (selectedValue) {
    submitLabel = "Save correction";
  } else if (isNow) {
    submitLabel = `Record ${type} now`;
  }

  return (
    <DialogFooter className="mt-4">
      <div>
        {selectedValue && currentStop ? (
          <ProgressClearControl
            canClear={canClear}
            currentStop={currentStop}
            formattedCurrent={
              formatStopProgressTimestamp(selectedValue, currentStop.timeZone)
                ?.display ?? selectedValue
            }
            isPending={isPending}
            onClear={onClear}
            type={type}
          />
        ) : null}
      </div>
      <div className="flex justify-end gap-2">
        <Button
          disabled={isPending}
          onClick={onCancel}
          type="button"
          variant="outline"
        >
          Cancel
        </Button>
        <Button
          disabled={
            isPending || !canEdit || !hasChanged || Boolean(validationError)
          }
          type="submit"
        >
          {submitLabel}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </DialogFooter>
  );
}
