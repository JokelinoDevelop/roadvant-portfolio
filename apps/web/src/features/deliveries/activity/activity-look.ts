import type { DeliveryActivityEvent } from "../deliveries.types";

/** What an event is about, for the list's filter. */
export type ActivityTopic = "stops" | "driver" | "customer" | "paperwork";

/**
 * How loudly a row speaks: `milestone` for a recorded arrival or departure,
 * `good` and `problem` for news either way, `plain` for the rest.
 */
export type ActivityTone = "milestone" | "good" | "problem" | "plain";

export type ActivityLook = {
  /** Null for the few events that belong to no filter, such as a duplicate. */
  topic: ActivityTopic | null;
  tone: ActivityTone;
  /** Housekeeping the system did by itself: a small dot and quiet text. */
  minor: boolean;
};

export const activityTopicLabels: Record<ActivityTopic, string> = {
  customer: "Customer",
  driver: "Driver",
  paperwork: "Documents and charges",
  stops: "Stops",
};

const look = (
  topic: ActivityTopic | null,
  tone: ActivityTone = "plain",
  minor = false
): ActivityLook => ({ minor, tone, topic });

const requestTones = {
  accepted: "good",
  assigned: "good",
  declined: "problem",
  revoked: "plain",
  sent: "plain",
} satisfies Record<string, ActivityTone>;

const checkInTones = {
  answered: "good",
  expired: "problem",
  requested: "plain",
} satisfies Record<string, ActivityTone>;

/** An email that went out as planned is housekeeping; one that did not is news. */
function emailLook(failed: boolean) {
  return failed ? look("driver", "problem") : look("driver", "plain", true);
}

/**
 * Where an event belongs and how it should look, so what moved the load
 * stands out from what the system did around it.
 */
export function activityLook(event: DeliveryActivityEvent): ActivityLook {
  switch (event.kind) {
    case "milestone": {
      return look("stops", event.newValue === null ? "plain" : "milestone");
    }

    case "stop_visit": {
      return look("stops", "plain", true);
    }

    case "driver_request": {
      return look("driver", requestTones[event.action]);
    }

    case "driver_progress": {
      return look("driver", event.action === "completed" ? "good" : "problem");
    }

    case "check_in": {
      return look(
        "driver",
        checkInTones[event.action],
        event.action === "requested"
      );
    }

    case "tracking": {
      return look("driver", "plain", true);
    }

    case "email_dispatch":
    case "cancellation_email": {
      return emailLook(event.status === "failed");
    }

    case "carrier":
    case "equipment_numbers": {
      return look("driver");
    }

    case "customer_notice":
    case "tracking_link": {
      return look("customer");
    }

    case "accessorial":
    case "carrier_rate":
    case "document": {
      return look("paperwork");
    }

    default: {
      return look(null);
    }
  }
}
