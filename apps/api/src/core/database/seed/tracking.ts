import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";

import { offsetByHours } from "@/common/utils/date";
import { geographyPoint } from "@/core/database/geography";
import {
  deliveryActivityEvents,
  deliveryTrackingPoints,
  deliveryTrackingSessions,
  deliveryStops,
  driverRequests,
  stopMilestoneHistory,
  stopVisits,
} from "@/core/database/schemas";
import type {
  Delivery,
  DeliveryActivityEventInsert,
  DeliveryStop,
  DeliveryTrackingSession,
  DeliveryTrackingSessionInsert,
  StopVisitInsert,
} from "@/core/database/schemas";
import type { ActivityDetails } from "@/deliveries/activity/activity.schema";

import { busyDaySessionSpecs } from "./busy-day-scenarios";
import { graphLookups, offsetByMinutes } from "./seeded-graph";
import type { SeededGraph, SeedTx } from "./seeded-graph";
import {
  DETECTED_PROGRESS_LOADS,
  detectedMilestones,
  seededStopVisits,
  stopVisitActivity,
} from "./stop-visits";
import type { SeededSessionTrail } from "./stop-visits";
import { SESSION_SPECS } from "./tracking-scenarios";
import type { SessionSpec } from "./tracking-scenarios";
import {
  remainingRoute,
  stopKeyframes,
  strayedLegRoute,
  trailPoints,
} from "./tracking-trails";

function sessionTimes(
  spec: SessionSpec,
  delivery: Delivery,
  stops: DeliveryStop[],
  now: Date
) {
  if (spec.window.kind === "trip") {
    const firstArrival = stops[0]?.arrivedAt;

    if (!firstArrival || !delivery.completedAt) {
      throw new Error(
        `Trip tracking needs a completed load: ${delivery.loadNumber}`
      );
    }

    return {
      startedAt: offsetByMinutes(firstArrival, -30),
      endedAt: delivery.completedAt,
      lastFixAt: delivery.completedAt,
    };
  }

  const { startHours, endHours, lastFixMinutesAgo = 1 } = spec.window;
  const endedAt = endHours === undefined ? null : offsetByHours(now, endHours);

  return {
    startedAt: offsetByHours(now, startHours),
    endedAt,
    lastFixAt: endedAt ?? offsetByMinutes(now, -lastFixMinutesAgo),
  };
}

function trackingActivity(
  session: DeliveryTrackingSession,
  action: "started" | "ended",
  actorId: string | null,
  occurredAt: Date
): DeliveryActivityEventInsert {
  return {
    id: `tracking:${session.id}:${action}`,
    deliveryId: session.deliveryId,
    actorId,
    occurredAt,
    details: {
      kind: "tracking",
      requestId: session.requestId,
      sessionId: session.id,
      action,
      reason: action === "ended" ? session.endReason : null,
    } satisfies ActivityDetails,
  };
}

/** Stop times on the detected-progress loads come from their visits, as the engine records them. */
async function markDetectedProgress(
  tx: SeedTx,
  planned: { trail: SeededSessionTrail; delivery: Delivery }[],
  visits: (StopVisitInsert & { id: string })[]
) {
  const milestones = planned
    .filter(({ delivery }) => DETECTED_PROGRESS_LOADS.has(delivery.loadNumber))
    .flatMap(({ trail }) =>
      visits
        .filter((visit) => visit.sessionId === trail.sessionId)
        .flatMap((visit) => detectedMilestones(visit, trail.stops))
    );

  // One statement at a time: a transaction has a single connection.
  for (const { stopId, milestone, visitId } of milestones) {
    const stopColumns =
      milestone === "arrival"
        ? { arrivalSource: "detected" as const, arrivalVisitId: visitId }
        : { departureSource: "detected" as const, departureVisitId: visitId };

    // oxlint-disable-next-line no-await-in-loop -- statements on one transaction run in sequence
    await tx
      .update(deliveryStops)
      .set(stopColumns)
      .where(eq(deliveryStops.id, stopId));

    // oxlint-disable-next-line no-await-in-loop -- statements on one transaction run in sequence
    await tx
      .update(stopMilestoneHistory)
      .set({ source: "detected" })
      .where(
        and(
          eq(stopMilestoneHistory.stopId, stopId),
          eq(stopMilestoneHistory.milestone, milestone)
        )
      );
  }
}

/** The geofence engine's visits for the seeded trails, with their activity. */
async function seedVisits(
  tx: SeedTx,
  planned: { trail: SeededSessionTrail; delivery: Delivery }[]
) {
  const rows = planned.flatMap(({ trail }) => seededStopVisits(trail));

  if (rows.length === 0) {
    return [];
  }

  const visits = await tx.insert(stopVisits).values(rows).returning();

  await markDetectedProgress(tx, planned, visits);

  await tx.insert(deliveryActivityEvents).values(
    visits.flatMap((visit) => {
      const trail = planned.find(
        (candidate) => candidate.trail.sessionId === visit.sessionId
      )?.trail;

      return trail ? stopVisitActivity(visit, trail.stops) : [];
    })
  );

  return visits;
}

/**
 * Phone tracking as the driver app records it: one session per tracking run,
 * its GPS fixes, and the timeline entries for starting and stopping. Daniel is
 * live on CRF-10484; Maya's phone went quiet on CRF-10542; Lucas is parked
 * en route on CRF-10552; the busy day's fleet reports along its lanes.
 */
export async function seedTracking(tx: SeedTx, graph: SeededGraph) {
  const { deliveryByLoad, stopsOf, requireAssignment } = graphLookups(graph);
  const installations = new Map<string, string>();

  const specs = [...SESSION_SPECS, ...busyDaySessionSpecs(graph.now)];

  const planned = specs.map((spec) => {
    const delivery = deliveryByLoad(spec.tenant, spec.loadNumber);
    const stops = stopsOf(delivery.id);
    const assignment = requireAssignment(delivery);
    const times = sessionTimes(spec, delivery, stops, graph.now);

    const keyframes =
      spec.keyframes?.(stops, graph.now) ?? stopKeyframes(stops);

    const points = trailPoints(
      keyframes,
      times.startedAt,
      times.lastFixAt,
      spec.intervalMinutes
    );

    const lastPoint = points.at(-1);
    const nextStop = stops.find((stop) => stop.arrivedAt === null);

    if (!lastPoint) {
      throw new Error(`Seeded session on ${spec.loadNumber} has no fixes`);
    }

    const installationId =
      installations.get(assignment.matchedUserId) ?? randomUUID();

    installations.set(assignment.matchedUserId, installationId);

    const id = randomUUID();

    const session: DeliveryTrackingSessionInsert = {
      id,
      organizationId: delivery.organizationId,
      deliveryId: delivery.id,
      requestId: assignment.id,
      driverId: assignment.matchedUserId,
      installationId,
      serverStartedAt: times.startedAt,
      clientStartedAt: offsetByMinutes(times.startedAt, -0.05),
      receivedAt: times.startedAt,
      endedAt: times.endedAt,
      // Seeded visits stand for the engine's work on these points.
      geofenceCursorSequence: points.at(-1)?.sequence ?? null,
      // Completing the load closes tracking on the server; the phone never stopped it.
      clientStoppedAt: spec.endReason === "completed" ? null : times.endedAt,
      endReason: times.endedAt ? spec.endReason : null,
      stopReceivedAt: times.endedAt,
      updatedAt: times.endedAt ?? lastPoint.capturedAt,
    };

    if (spec.withRemainingRoute && nextStop) {
      Object.assign(session, remainingRoute(lastPoint, nextStop));
    }

    if (spec.offRouteMinutes && nextStop) {
      Object.assign(
        session,
        strayedLegRoute(lastPoint, nextStop, spec.offRouteMinutes)
      );
    }

    if (spec.stoppedMinutes) {
      session.stationarySince = offsetByMinutes(
        lastPoint.capturedAt,
        -spec.stoppedMinutes
      );

      session.stationaryLatitude = lastPoint.latitude;
      session.stationaryLongitude = lastPoint.longitude;
      session.stationaryPointAt = lastPoint.capturedAt;
    }

    if (spec.withUnmarkedVisit && stops[0]) {
      session.unmarkedVisitStopId = stops[0].id;
      session.unmarkedVisitPointAt = lastPoint.capturedAt;
    }

    return {
      id,
      session,
      points,
      lastPoint,
      delivery,
      trail: {
        sessionId: id,
        organizationId: delivery.organizationId,
        deliveryId: delivery.id,
        stops,
        keyframes,
        startedAt: times.startedAt,
        lastFixAt: lastPoint.capturedAt,
      },
    };
  });

  const sessions = await tx
    .insert(deliveryTrackingSessions)
    .values(planned.map(({ session }) => session))
    .returning();

  const pointRows = planned.flatMap(({ id, points }) =>
    points.map((point) => ({
      sessionId: id,
      sequence: point.sequence,
      clientCapturedAt: point.capturedAt,
      capturedAt: point.capturedAt,
      receivedAt: offsetByMinutes(point.capturedAt, 0.1),
      latitude: point.latitude,
      longitude: point.longitude,
      accuracy: point.accuracy,
    }))
  );

  await tx.insert(deliveryTrackingPoints).values(pointRows);

  // As the geofence engine would after evaluating them, open sessions keep
  // their newest point as the last position.
  for (const { id, session, lastPoint } of planned) {
    if (!session.endedAt) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One transaction runs its statements in order.
      await tx
        .update(deliveryTrackingSessions)
        .set({
          lastPosition: geographyPoint(lastPoint.latitude, lastPoint.longitude),
          lastPositionAt: lastPoint.capturedAt,
        })
        .where(eq(deliveryTrackingSessions.id, id));
    }
  }

  const visits = await seedVisits(tx, planned);

  const events = sessions.flatMap((session) => {
    const source = planned.find((candidate) => candidate.id === session.id);

    const started = trackingActivity(
      session,
      "started",
      session.driverId,
      session.serverStartedAt
    );

    if (!session.endedAt || !source) {
      return [started];
    }

    // Completing the load closes tracking as the broker who completed it.
    const endedBy =
      session.endReason === "completed"
        ? source.delivery.completedBy
        : session.driverId;

    return [
      started,
      trackingActivity(session, "ended", endedBy, session.endedAt),
    ];
  });

  await tx.insert(deliveryActivityEvents).values(events);

  // The first tracking run marks the assignment started, as the driver app does.
  const firstStarts = new Map<string, Date>();

  for (const session of sessions) {
    const known = firstStarts.get(session.requestId);

    if (!known || session.serverStartedAt < known) {
      firstStarts.set(session.requestId, session.serverStartedAt);
    }
  }

  // One statement at a time: a transaction has a single connection.
  for (const [requestId, startedAt] of firstStarts) {
    // oxlint-disable-next-line no-await-in-loop -- statements on one transaction run in sequence
    await tx
      .update(driverRequests)
      .set({ startedAt })
      .where(eq(driverRequests.id, requestId));
  }

  return {
    sessions: sessions.length,
    points: pointRows.length,
    visits,
    trails: planned.map(({ trail }) => trail),
  };
}
