import { stopLabelFor } from "@/deliveries/activity/activity-event";
import { offRouteMinutes } from "@/deliveries/geofencing/off-route";
import {
  stationaryPeriodOf,
  stoppedEnRoute,
} from "@/deliveries/geofencing/stopped-en-route";

import {
  locationLostNotification,
  requestExpiredNotification,
  runningLateNotification,
} from "../notification-events";
import type { BrokerNotificationEvent } from "../notification.schema";
import type { AttentionCandidate } from "./attention-candidates.repository";

/** The notifications a candidate delivery's matching rules call for. */
export function attentionCandidateEvents(
  candidate: AttentionCandidate,
  nowMs: number
): BrokerNotificationEvent[] {
  const { deliveryId, loadNumber, nextStop, latestRequest, lastSignalAt } =
    candidate;

  const events: BrokerNotificationEvent[] = [];

  if (candidate.runningLate && nextStop) {
    events.push(
      runningLateNotification({
        deliveryId,
        loadNumber,
        stopId: nextStop.id,
        stopLabel: stopLabelFor(nextStop),
        offRouteMinutes: offRouteMinutes(candidate.routeOffSince, lastSignalAt),
        stoppedMinutes: stoppedEnRoute(stationaryPeriodOf(candidate), nowMs)
          ?.minutes,
      })
    );
  }

  if (candidate.requestExpired && latestRequest) {
    events.push(
      requestExpiredNotification({
        deliveryId,
        loadNumber,
        requestId: latestRequest.id,
        driverEmail: latestRequest.email,
        driverName: latestRequest.driverName,
      })
    );
  }

  if (candidate.noLocation && lastSignalAt) {
    events.push(
      locationLostNotification({ deliveryId, loadNumber, lastSignalAt })
    );
  }

  return events;
}
