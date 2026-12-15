import {
  deliveryActivityEvents,
  driverCancellationEmails,
} from "@/core/database/schemas";
import type { DriverRequest } from "@/core/database/schemas";
import type { ActivityDetails } from "@/deliveries/activity/activity.schema";
import {
  CANCELLATION_EMAIL_MAX_ATTEMPTS,
  CANCELLATION_EMAIL_RETRY_MS,
} from "@/deliveries/email/driver-cancellation-email.constants";

import { offsetByMinutes } from "./seeded-graph";
import type { SeededGraph, SeedTx } from "./seeded-graph";

/** Attempts spaced as the outbox worker retries them. */
const RETRY_SPACING_MINUTES = CANCELLATION_EMAIL_RETRY_MS / 60_000;

/**
 * Daniel's give-back email reached the broker; Maya's failed after every
 * attempt. Which is which follows the driver, so the order of loads never matters.
 */
function outcomeFor(request: DriverRequest, graph: SeededGraph) {
  const failed = request.matchedUserId === graph.actors.secondDriver.id;
  const cancelledAt = request.cancelledAt ?? graph.now;

  if (failed) {
    const lastAttemptAt = offsetByMinutes(
      cancelledAt,
      CANCELLATION_EMAIL_MAX_ATTEMPTS * RETRY_SPACING_MINUTES
    );

    return {
      status: "failed" as const,
      attemptCount: CANCELLATION_EMAIL_MAX_ATTEMPTS,
      lastAttemptAt,
      sentAt: null,
      failureSummary: `Email delivery could not be confirmed after ${CANCELLATION_EMAIL_MAX_ATTEMPTS} attempts`,
      updatedAt: lastAttemptAt,
    };
  }

  const sentAt = offsetByMinutes(cancelledAt, RETRY_SPACING_MINUTES);

  return {
    status: "sent" as const,
    attemptCount: 1,
    lastAttemptAt: sentAt,
    sentAt,
    failureSummary: null,
    updatedAt: sentAt,
  };
}

/** The email telling the broker a driver gave a load back, one per cancelled assignment. */
export async function seedCancellationEmails(tx: SeedTx, graph: SeededGraph) {
  const cancelled = graph.requests.filter(
    (request) => request.state === "cancelled" && request.cancelledAt
  );

  if (cancelled.length === 0) {
    return 0;
  }

  const rows = cancelled.map((request) => ({
    requestId: request.id,
    // The driver progress service emails whoever sent the offer.
    recipientId: request.senderId,
    createdAt: request.cancelledAt ?? graph.now,
    nextAttemptAt: request.cancelledAt ?? graph.now,
    ...outcomeFor(request, graph),
  }));

  await tx.insert(driverCancellationEmails).values(rows);

  await tx.insert(deliveryActivityEvents).values(
    rows.map((row) => {
      const request = cancelled.find(
        (candidate) => candidate.id === row.requestId
      );

      if (!request) {
        throw new Error(`Cancellation email ${row.requestId} lost its request`);
      }

      return {
        id: `cancellation-email:${row.requestId}:${row.status}`,
        deliveryId: request.deliveryId,
        actorId: null,
        occurredAt: row.updatedAt,
        details: {
          kind: "cancellation_email",
          requestId: row.requestId,
          status: row.status,
          failureSummary: row.failureSummary,
        } satisfies ActivityDetails,
      };
    })
  );

  return rows.length;
}
