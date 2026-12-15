import { TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

import type { DeliveryStop } from "../../deliveries.types";
import { useDismissStopWarnings } from "./dismiss-stop-warnings.mutation";

type StopWarningsNoticeProps = {
  organizationId: string;
  deliveryId: string;
  stop: Pick<
    DeliveryStop,
    "id" | "arrivedAt" | "arrivalFarFromStopAt" | "visitedOutOfOrderAt"
  >;
  canManage: boolean;
};

/** What the truck's location says is off about this stop, with a way to dismiss it. */
export function StopWarningsNotice({
  organizationId,
  deliveryId,
  stop,
  canManage,
}: StopWarningsNoticeProps) {
  const dismiss = useDismissStopWarnings(organizationId, deliveryId);

  const messages = [
    stop.arrivalFarFromStopAt
      ? "Arrival was tapped while the driver's phone placed the truck far from this stop. Check the arrival time."
      : null,
    stop.visitedOutOfOrderAt && !stop.arrivedAt
      ? "The truck stayed at this stop while another stop was next in the plan."
      : null,
  ].filter((message) => message !== null);

  if (messages.length === 0) {
    return null;
  }

  return (
    <div className="border-warning/40 bg-warning/10 col-span-2 col-start-2 flex flex-wrap items-start justify-between gap-3 rounded-lg border px-3 py-2.5">
      <div className="flex min-w-0 gap-2">
        <TriangleAlert
          aria-hidden="true"
          className="text-warning-text mt-0.5 size-4 shrink-0"
        />
        <div className="space-y-1">
          {messages.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      </div>
      {canManage ? (
        <Button
          disabled={dismiss.isPending}
          onClick={() => {
            dismiss.mutate(stop.id);
          }}
          size="sm"
          variant="outline"
        >
          Dismiss
        </Button>
      ) : null}
    </div>
  );
}
