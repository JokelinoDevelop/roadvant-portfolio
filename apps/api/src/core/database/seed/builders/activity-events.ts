import {
  DeliveryActivityEventInsert,
  DeliveryStop,
  DriverRequest,
  RequestEmailDispatch,
  StopMilestoneHistory,
} from "@/core/database/schemas";
import type { SeedActors } from "@/core/database/seed/actors";
import type { RequestScenario } from "@/core/database/seed/builders/requests";
import {
  dispatchActivityId,
  milestoneActivityId,
  requestActivityId,
  stopLabelFor,
} from "@/deliveries/activity/activity-event";
import type { ActivityDetails } from "@/deliveries/activity/activity.schema";

type ActivitySources = {
  scenarios: RequestScenario[];
  requestFor: (scenario: RequestScenario) => DriverRequest;
  dispatchFor: (requestId: string) => RequestEmailDispatch;
  milestones: StopMilestoneHistory[];
  stopFor: (stopId: string) => DeliveryStop;
  actors: SeedActors;
};

function requestActivity(
  request: DriverRequest,
  actorId: string,
  action: "sent" | "accepted" | "declined" | "revoked",
  occurredAt: Date
): DeliveryActivityEventInsert {
  return {
    actorId,
    deliveryId: request.deliveryId,
    details: {
      action,
      email: request.email,
      kind: "driver_request",
      requestId: request.id,
    } satisfies ActivityDetails,
    id: requestActivityId(request.id, action),
    occurredAt,
  };
}

export function buildActivityRows({
  scenarios,
  requestFor,
  dispatchFor,
  milestones,
  stopFor,
  actors,
}: ActivitySources): DeliveryActivityEventInsert[] {
  const requestEvents = scenarios.flatMap((source) => {
    const request = requestFor(source);

    const events = [
      requestActivity(request, actors.broker.id, "sent", request.sentAt),
    ];

    if (request.acceptedAt && request.acceptedBy) {
      events.push(
        requestActivity(
          request,
          request.acceptedBy,
          "accepted",
          request.acceptedAt
        )
      );
    }

    if (request.declinedAt && request.declinedBy) {
      events.push(
        requestActivity(
          request,
          request.declinedBy,
          "declined",
          request.declinedAt
        )
      );
    }

    if (request.cancelledAt && request.cancelledBy) {
      events.push({
        actorId: request.cancelledBy,
        deliveryId: request.deliveryId,
        details: {
          action: "cancelled",
          kind: "driver_progress",
          requestId: request.id,
        } satisfies ActivityDetails,
        // Matches the ID the driver-progress service appends.
        id: `driver:${request.id}:cancelled`,
        occurredAt: request.cancelledAt,
      });
    }

    if (request.revokedAt) {
      events.push(
        requestActivity(request, actors.broker.id, "revoked", request.revokedAt)
      );
    }

    return events;
  });

  const dispatchEvents = scenarios.map((source) => {
    const request = requestFor(source);
    const dispatch = dispatchFor(request.id);
    const { status } = source.config.dispatch;

    return {
      actorId: actors.broker.id,
      deliveryId: request.deliveryId,
      details: {
        failureSummary: dispatch.failureSummary,
        kind: "email_dispatch",
        requestId: request.id,
        status,
      } satisfies ActivityDetails,
      id: dispatchActivityId(dispatch.id, status),
      occurredAt:
        dispatch.sentAt ?? dispatch.lastAttemptAt ?? dispatch.createdAt,
    };
  });

  const milestoneEvents = milestones.map((history) => {
    const stop = stopFor(history.stopId);

    return {
      actorId: history.actorId,
      deliveryId: stop.deliveryId,
      details: {
        kind: "milestone",
        milestone: history.milestone,
        newValue: history.newValue?.toISOString() ?? null,
        oldValue: history.oldValue?.toISOString() ?? null,
        stopId: stop.id,
        stopLabel: stopLabelFor(stop),
      } satisfies ActivityDetails,
      id: milestoneActivityId(history.id),
      occurredAt: history.occurredAt,
    };
  });

  return [...requestEvents, ...dispatchEvents, ...milestoneEvents];
}
