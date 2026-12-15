import { checkInAnswerPhrase } from "@roadvant/shared/notification-copy";

import type { DeliveryActivityEvent } from "../deliveries.types";

const triggerLabels = {
  running_late: "the load was running late",
  no_location: "tracking went quiet",
  manual: "a dispatcher asked",
} satisfies Record<
  Extract<DeliveryActivityEvent, { kind: "check_in" }>["trigger"],
  string
>;

type CheckInEventDetailsProps = {
  event: Extract<DeliveryActivityEvent, { kind: "check_in" }>;
};

/** A driver check-in: asked, answered, or left without a reply. */
export function CheckInEventDetails({ event }: CheckInEventDetailsProps) {
  if (event.action === "requested") {
    return (
      <>
        <p className="text-foreground font-medium">Check-in requested</p>
        <p>Asked because {triggerLabels[event.trigger]}.</p>
      </>
    );
  }

  if (event.action === "answered" && event.answer) {
    const phrase = checkInAnswerPhrase(event.answer, event.delayMinutes);

    return (
      <>
        <p className="text-foreground font-medium">Driver checked in</p>
        <p>{phrase.charAt(0).toUpperCase() + phrase.slice(1)}</p>
      </>
    );
  }

  return (
    <p className="text-foreground font-medium">No reply to the check-in</p>
  );
}
