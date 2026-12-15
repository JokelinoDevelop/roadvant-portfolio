import { MailWarning, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { DeliveryDetail } from "../deliveries.types";
import type { DelayNotice } from "../notify-customer/delay-notice";
import type { LoadDialogs } from "./load-actions/load-dialogs";
import { loadStatusLine } from "./load-status";
import type { NextStep } from "./next-step/next-step";

type LoadStandingProps = {
  delivery: DeliveryDetail;
  step: NextStep;
  /** Null until the browser's clock is read; the sentence waits for it. */
  now: number | null;
  dialogs: LoadDialogs;
  canShareTracking: boolean;
  /** The stop running late; null while the load is not late. */
  delayNotice: DelayNotice | null;
};

type Urgency = "late" | "at-risk" | null;

/** Whether the load waits on the office: late, or about to be. */
function urgencyOf(step: NextStep): Urgency {
  if (step.kind === "late") {
    return "late";
  }

  if (step.kind === "needs_driver" || step.kind === "awaiting_driver") {
    if (step.lateByMs !== null) {
      return "late";
    }

    return step.kind === "needs_driver" && step.tone === "at-risk"
      ? "at-risk"
      : null;
  }

  return step.kind === "to_stop" && step.tone === "at-risk" ? "at-risk" : null;
}

/**
 * Where the load stands, in one line under its name. A load that needs the
 * office says so in a tinted band, with telling the customer on it while
 * they have not been told. The line keeps its height either way, so the
 * page does not move when the clock is read.
 */
export function LoadStanding({
  delivery,
  step,
  now,
  dialogs,
  canShareTracking,
  delayNotice,
}: LoadStandingProps) {
  if (now === null) {
    return <div className="min-h-9" />;
  }

  const sentence = loadStatusLine(delivery, step, now);
  const urgency = urgencyOf(step);

  if (urgency === null) {
    return (
      <p className="text-muted-foreground text-control flex min-h-9 items-center wrap-anywhere">
        {sentence}
      </p>
    );
  }

  const last = delivery.lastCustomerNotice;

  const told =
    step.kind === "late" && last !== null && last.stopId === step.next.stop.id;

  const notice = canShareTracking && !told ? delayNotice : null;

  return (
    <div
      className={cn(
        "text-control flex min-h-9 flex-wrap items-center gap-x-2 gap-y-2 rounded-md px-3 py-2 font-medium sm:py-1",
        urgency === "late"
          ? "bg-destructive-soft text-destructive-text"
          : "bg-warning-soft text-warning-text"
      )}
    >
      <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
      <p className="min-w-0 flex-1 wrap-anywhere max-sm:basis-[calc(100%-1.5rem)]">
        {sentence}
      </p>
      {notice === null ? null : (
        <Button
          className="max-sm:ml-6 max-sm:min-h-9"
          onClick={() => dialogs.show({ kind: "notify_customer", notice })}
          size="xs"
          variant="outline"
        >
          <MailWarning aria-hidden="true" />
          Notify customer
        </Button>
      )}
    </div>
  );
}
