import {
  Check,
  CircleCheck,
  Clock,
  Plus,
  Send,
  UserRoundPlus,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { useHotkey } from "@/hooks/use-hotkey";

import type { DeliveryDetail, DeliveryStop } from "../deliveries.types";
import type { StopEditors } from "../stops/stop-editors";
import type { LoadDialogs } from "./load-actions/load-dialogs";
import type { NextStep } from "./next-step/next-step";

type LoadPrimaryActionProps = {
  delivery: DeliveryDetail;
  step: NextStep;
  dialogs: LoadDialogs;
  stopEditors: StopEditors;
  /** Completing waits for refreshes and pending writes (`useLifecycleBlocked`). */
  lifecycleBlocked: boolean;
};

/**
 * The header's main button: the one thing the load needs next, by its state
 * (see `nextStepFor`). Recording an arrival or departure also answers to A.
 * A load with nothing to do next (waiting on the driver, closed) has none.
 */
export function LoadPrimaryAction({
  delivery,
  step,
  dialogs,
  stopEditors,
  lifecycleBlocked,
}: LoadPrimaryActionProps) {
  const working =
    step.kind === "to_stop" || step.kind === "late" || step.kind === "on_site"
      ? step.next
      : null;

  const milestone = step.kind === "on_site" ? "departure" : "arrival";

  useHotkey(
    "a",
    () => {
      if (working) {
        stopEditors.editProgress(working.stop.id, milestone);
      }
    },
    {
      enabled:
        working !== null &&
        stopEditors.canRecordProgress &&
        !stopEditors.isBusy(working.stop.id) &&
        !dialogs.open,
    }
  );

  switch (step.kind) {
    case "plan_route": {
      return stopEditors.canManage ? (
        <Button
          size="lg"
          className="max-sm:w-full"
          disabled={!stopEditors.canAddStop}
          onClick={() => stopEditors.addStop()}
        >
          <Plus aria-hidden="true" />
          Add the first stop
        </Button>
      ) : null;
    }

    case "needs_driver": {
      return delivery.allowedActions.includes("send_request") ? (
        <Button
          size="lg"
          className="max-sm:w-full"
          onClick={() => dialogs.show({ kind: "send_request" })}
        >
          {delivery.carrier ? (
            <Send aria-hidden="true" />
          ) : (
            <UserRoundPlus aria-hidden="true" />
          )}
          {delivery.carrier ? "Send driver request" : "Assign driver"}
        </Button>
      ) : null;
    }

    // A late load's notice to the customer is on the band under the name.
    case "to_stop":
    case "late":
    case "on_site": {
      return (
        <RecordProgressButton
          milestone={milestone}
          stop={step.next.stop}
          stopEditors={stopEditors}
        />
      );
    }

    case "ready_to_complete": {
      return delivery.allowedActions.includes("complete") ? (
        <Button
          size="lg"
          className="max-sm:w-full"
          disabled={lifecycleBlocked}
          onClick={() => dialogs.show({ kind: "complete" })}
        >
          <CircleCheck aria-hidden="true" />
          Complete load
        </Button>
      ) : null;
    }

    default: {
      return null;
    }
  }
}

type RecordProgressButtonProps = {
  stopEditors: StopEditors;
  stop: DeliveryStop;
  milestone: "arrival" | "departure";
};

function RecordProgressButton({
  stopEditors,
  stop,
  milestone,
}: RecordProgressButtonProps) {
  if (!stopEditors.canRecordProgress) {
    return null;
  }

  return (
    <Button
      size="lg"
      className="max-sm:w-full"
      disabled={stopEditors.isBusy(stop.id)}
      onClick={() => stopEditors.editProgress(stop.id, milestone)}
    >
      {milestone === "arrival" ? (
        <Check aria-hidden="true" />
      ) : (
        <Clock aria-hidden="true" />
      )}
      {milestone === "arrival" ? "Record arrival" : "Record departure"}
      <Kbd aria-hidden="true">A</Kbd>
    </Button>
  );
}
