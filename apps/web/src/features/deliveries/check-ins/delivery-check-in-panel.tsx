import { checkInAnswerPhrase } from "@roadvant/shared/notification-copy";
import { useState } from "react";

import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { StatusDot } from "@/components/app/status-badge";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { useNow } from "@/hooks/use-now";
import { formatShortDateTimeInZone } from "@/lib/date-formatting";

import type { DeliveryDetail } from "../deliveries.types";
import { checkInConfirmation } from "./check-in-confirmation";
import { checkInStatus } from "./check-in-status";
import type { CheckInStatus } from "./check-in-status";
import { useRequestCheckIn } from "./request-check-in.mutation";

type DeliveryCheckInPanelProps = {
  delivery: DeliveryDetail;
  organizationId: string;
};

/**
 * The driver check-in as one fact under the driver: what they answered,
 * that a question is waiting, or that nobody replied, with the link that
 * asks (again). Whoever may record stop progress on the active load may
 * ask, while nothing waits. Shown only on an active load or once a check-in
 * exists.
 */
export function DeliveryCheckInPanel({
  delivery,
  organizationId,
}: DeliveryCheckInPanelProps) {
  const now = useNow(60_000);
  const requestCheckIn = useRequestCheckIn(organizationId, delivery.id);
  const [confirming, setConfirming] = useState(false);
  const isActive = delivery.status === "active";

  if (!(isActive || delivery.latestCheckIn)) {
    return null;
  }

  const status =
    now === null
      ? ({ kind: "none" } as const)
      : checkInStatus(delivery.latestCheckIn, now);

  // Nothing to grey out while one waits: the line says it is waiting.
  const canAsk =
    status.kind !== "waiting" &&
    delivery.allowedActions.includes("record_stop_progress") &&
    delivery.currentRequest?.state === "accepted";

  if (status.kind === "none" && !canAsk) {
    return null;
  }

  return (
    <section
      aria-label="Driver check-in"
      // The columns of the facts under it, so the labels line up.
      className="grid grid-cols-[minmax(0,7.75rem)_minmax(0,1fr)] gap-x-3 text-sm"
    >
      <h3 className="text-muted-foreground font-normal">Check-in</h3>
      <div className="grid min-w-0 justify-items-start gap-1">
        <CheckInStatusText status={status} />
        {canAsk ? (
          <button
            className="text-primary-text text-control focus-visible:ring-ring/40 rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50"
            disabled={requestCheckIn.isPending}
            onClick={() => setConfirming(true)}
            type="button"
          >
            {status.kind === "none" ? "Request check-in" : "Ask again"}
          </button>
        ) : null}
      </div>
      <ConfirmDialog
        confirmLabel="Ask the driver"
        description={checkInConfirmation(delivery.loadNumber)}
        onConfirm={() => requestCheckIn.mutate()}
        onOpenChange={setConfirming}
        open={confirming}
        title="Request a check-in?"
      />
    </section>
  );
}

type CheckInStatusTextProps = {
  status: CheckInStatus;
};

function CheckInStatusText({ status }: CheckInStatusTextProps) {
  const timeZone = useOrganizationTimeZone();

  switch (status.kind) {
    case "waiting": {
      return (
        <p className="font-medium">
          Waiting for the driver&apos;s reply
          <span className="text-muted-foreground font-normal">
            {" "}
            · {status.minutesLeft} min left
          </span>
        </p>
      );
    }

    case "unanswered": {
      return (
        // The driver's number is right above wherever this is shown.
        <p className="flex items-center gap-1.5 font-medium">
          <StatusDot tone="at-risk" />
          No reply
        </p>
      );
    }

    case "answered": {
      const { checkIn } = status;
      const phrase = checkInAnswerPhrase(checkIn.answer, checkIn.delayMinutes);

      return (
        <>
          <p className="font-medium">
            {phrase.charAt(0).toUpperCase() + phrase.slice(1)}
          </p>
          {checkIn.note ? (
            <p className="text-muted-foreground">“{checkIn.note}”</p>
          ) : null}
          {checkIn.answeredAt ? (
            <p className="text-muted-foreground text-xs">
              {formatShortDateTimeInZone(checkIn.answeredAt, timeZone)}
            </p>
          ) : null}
        </>
      );
    }

    default: {
      return null;
    }
  }
}
