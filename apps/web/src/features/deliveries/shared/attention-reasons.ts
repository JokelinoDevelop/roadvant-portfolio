import { CHECK_IN_ANSWER_LABELS } from "@roadvant/shared/check-ins";
import { checkInAnswerPhrase } from "@roadvant/shared/notification-copy";

import { standingAnswer } from "../check-ins/check-in-status";
import type { CheckIn } from "../check-ins/check-in-status";
import type { DeliveryListItem } from "../deliveries.types";
import { formatWindowDuration } from "./delivery-window-state";

export type AttentionReason = DeliveryListItem["attentionReasons"][number];

/** What else is known about the load that explains a reason. */
export type AttentionContext = {
  /** Minutes stopped away from its stops (20 or more); null otherwise. */
  stoppedMinutes: number | null;
  /** The driver's check-in answer from the last hour; null otherwise. */
  driverAnswer: CheckIn | null;
};

/**
 * The context a list row carries for its reasons. Without the client clock
 * (SSR, hydration) a check-in answer cannot be judged recent, so it waits.
 */
export function attentionContextOf(
  row: Pick<DeliveryListItem, "tracking" | "latestCheckIn">,
  nowMs: number | null
): AttentionContext {
  return {
    stoppedMinutes: row.tracking?.stoppedEnRoute?.minutes ?? null,
    driverAnswer:
      nowMs === null ? null : standingAnswer(row.latestCheckIn, nowMs),
  };
}

export type AttentionReasonDisplay = {
  /** Short chip text: "Late 35 m". */
  label: string;
  /** Amber for a soft signal, red for a missed commitment. */
  tone: "red" | "amber";
  /** What happened and what fixes it, for the preview. */
  explanation: string;
};

const MINUTE_MS = 60_000;

/** Wording for one Needs attention reason, from the values the API sends. */
export function describeAttentionReason(
  reason: AttentionReason,
  context: AttentionContext
): AttentionReasonDisplay {
  switch (reason.kind) {
    case "late": {
      const late = formatWindowDuration(
        reason.minutesLate * MINUTE_MS,
        "floor"
      );

      return withDriverAnswer(
        withStopped(
          {
            explanation: `The next stop's window ended ${late} ago with no arrival recorded. Check in with the driver or record the arrival.`,
            label: `Late ${late}`,
            tone: "red",
          },
          context
        ),
        context
      );
    }

    case "running_late": {
      const late = formatWindowDuration(
        reason.minutesLate * MINUTE_MS,
        "floor"
      );

      return withDriverAnswer(
        withStopped(
          {
            explanation: `At the driver's current pace the next stop is reached ${late} after its window ends. Warn the customer or check in with the driver.`,
            label: `Running late ${late}`,
            tone: "amber",
          },
          context
        ),
        context
      );
    }

    case "no_driver": {
      const until =
        reason.minutesUntilPickup > 0
          ? formatWindowDuration(reason.minutesUntilPickup * MINUTE_MS, "ceil")
          : null;

      return {
        explanation: until
          ? `No driver has this load and pickup is in ${until}. Send a request.`
          : "No driver has this load and the pickup window has started. Send a request.",
        label: until
          ? `No driver · pickup in ${until}`
          : "No driver · pickup open",
        tone: "red",
      };
    }

    case "request_expired": {
      return {
        explanation:
          "The driver didn't answer before the offer expired. Resend it or offer the load to another driver.",
        label: "Request expired",
        tone: "red",
      };
    }

    case "request_declined": {
      return {
        explanation:
          "The driver declined this load. Offer it to another driver.",
        label: "Declined by driver",
        tone: "red",
      };
    }

    case "missing_proof_of_delivery": {
      return {
        explanation:
          "The load is delivered but a required stop is missing its signed BOL photo or the receiver's name. Ask the driver to upload proof of delivery before invoicing.",
        label: "Missing proof of delivery",
        tone: "amber",
      };
    }

    case "detention_to_review": {
      return {
        explanation:
          "The load is delivered and a detention or lumper charge is waiting for review. Approve, adjust or waive it before invoicing.",
        label: "Detention to review",
        tone: "amber",
      };
    }

    case "unread_messages": {
      return {
        explanation:
          "The driver sent messages you haven't read. Open the chat to read and answer them.",
        label: "Unread messages",
        tone: "amber",
      };
    }

    case "arrival_far_from_stop": {
      return {
        explanation:
          "The driver tapped arrival while their phone placed the truck far from the stop. Check the arrival time, correct it if needed, or dismiss the warning on the stop.",
        label: "Arrival tapped far away",
        tone: "amber",
      };
    }

    case "visited_out_of_order": {
      return {
        explanation:
          "The truck stayed at a stop that was not next in the plan. Check the stop order with the driver, or dismiss the warning on the stop.",
        label: "Stop visited out of order",
        tone: "amber",
      };
    }

    case "inside_restricted_zone": {
      return {
        explanation:
          "The truck is inside an area your company marked as restricted. Call the driver to check why.",
        label: "In a restricted zone",
        tone: "red",
      };
    }

    default: {
      const quiet = formatWindowDuration(
        reason.minutesSinceLocation * MINUTE_MS,
        "floor"
      );

      return withDriverAnswer(
        {
          explanation: `The driver's phone hasn't reported a location for ${quiet}. Tracking may be paused or the phone offline; call the driver.`,
          label: `No location ${quiet}`,
          tone: "amber",
        },
        context
      );
    }
  }
}

/**
 * A late load that is also stopped says so: together they explain the delay.
 * Stopped alone is never a reason (drivers take required breaks).
 */
function withStopped(
  display: AttentionReasonDisplay,
  { stoppedMinutes }: AttentionContext
): AttentionReasonDisplay {
  if (!stoppedMinutes) {
    return display;
  }

  const stopped = formatWindowDuration(stoppedMinutes * MINUTE_MS, "floor");

  return {
    ...display,
    label: `${display.label}, stopped ${stopped}`,
    explanation: `${display.explanation} The truck has been stopped away from its stops for ${stopped}.`,
  };
}

/**
 * A late or silent load whose driver answered a check-in in the last hour
 * says what they answered, so the dispatcher need not open the load.
 */
function withDriverAnswer(
  display: AttentionReasonDisplay,
  { driverAnswer }: AttentionContext
): AttentionReasonDisplay {
  if (!driverAnswer?.answer) {
    return display;
  }

  const label = CHECK_IN_ANSWER_LABELS[driverAnswer.answer].toLowerCase();

  const phrase = checkInAnswerPhrase(
    driverAnswer.answer,
    driverAnswer.delayMinutes
  );

  return {
    ...display,
    label: `${display.label} · driver: ${label}`,
    explanation: `${display.explanation} The driver checked in: ${phrase}.`,
  };
}
