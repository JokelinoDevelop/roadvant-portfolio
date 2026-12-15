import { describe, expect, it } from "vitest";

import type { DeliveryListItem } from "../deliveries.types";
import { closeOutNeeds, rowAction } from "./dispatch-row-action";

const now = Date.parse("2026-12-04T15:00:00.000Z");

const minutesAgo = (minutes: number) =>
  new Date(now - minutes * 60_000).toISOString();

function row(overrides: Partial<DeliveryListItem>): DeliveryListItem {
  return {
    allowedActions: ["edit", "record_stop_progress", "send_request"],
    attentionReasons: [],
    attentionSnoozedUntil: null,
    carrier: null,
    carrierRateCents: null,
    currentRequest: {
      driverName: "Maya Patel",
      driverPhone: null,
      email: "maya@fleet.test",
      expired: false,
      id: "request-1",
      rosterDriverName: "Maya Patel",
      state: "accepted",
    },
    customer: { archivedAt: null, id: "customer-1", name: "Acme Logistics" },
    destination: null,
    driverPayCents: null,
    finalStop: null,
    id: "delivery-1",
    latestCheckIn: null,
    loadNumber: "LOAD-1",
    marginCents: null,
    nextStop: {
      appointmentEnd: null,
      appointmentStart: null,
      arrivedAt: null,
      departedAt: null,
      id: "stop-1",
      locationName: "Riverbend Foods",
      position: 0,
      timeZone: "America/Chicago",
      type: "pickup",
    },
    origin: null,
    rateCents: null,
    rosterDriver: null,
    status: "active",
    stopProgress: { completed: 0, total: 2 },
    tracking: null,
    trailerNumber: null,
    truckNumber: null,
    updatedAt: minutesAgo(30),
    ...overrides,
  };
}

function trackingAt(lastLocationAt: string): DeliveryListItem["tracking"] {
  return {
    eta: null,
    lastLocationAt,
    offRouteMinutes: null,
    progressMayBeStale: false,
    remainingDistanceMeters: null,
    stoppedEnRoute: null,
  };
}

describe(rowAction, () => {
  it("leaves giving a driver to the row's driver cell", () => {
    for (const status of ["draft", "awaiting_driver"] as const) {
      expect(rowAction(row({ currentRequest: null, status }), now)).toBeNull();
    }
  });

  it("leaves arrivals to a truck that reports where it is, and to the office once it goes quiet", () => {
    const reporting = row({ tracking: trackingAt(minutesAgo(3)) });
    const quiet = row({ tracking: trackingAt(minutesAgo(40)) });

    expect(rowAction(reporting, now)).toBeNull();

    expect(rowAction(quiet, now)).toStrictEqual({
      action: "record_arrival",
      kind: "quick",
      label: "Record arrival",
    });
  });

  it("asks a reporting driver who runs late, but not twice while they have not answered", () => {
    const late = row({
      attentionReasons: [{ kind: "running_late", minutesLate: 25 }],
      tracking: trackingAt(minutesAgo(3)),
    });

    expect(rowAction(late, now)).toStrictEqual({ kind: "check_in" });

    expect(
      rowAction(
        {
          ...late,
          latestCheckIn: {
            answer: null,
            answeredAt: null,
            delayMinutes: null,
            expiresAt: new Date(now + 10 * 60_000).toISOString(),
            id: "check-in-1",
            note: null,
            requestedAt: minutesAgo(5),
            state: "open",
            trigger: "running_late",
          },
        },
        now
      )
    ).toBeNull();
  });

  it("opens the chat for a load listed for its unread messages", () => {
    expect(
      rowAction(row({ attentionReasons: [{ kind: "unread_messages" }] }), now)
    ).toStrictEqual({ kind: "chat" });
  });

  it("sends a delivered load to what still keeps it from being invoiced, proof first", () => {
    const delivered = row({
      attentionReasons: [
        { kind: "detention_to_review" },
        { kind: "missing_proof_of_delivery" },
      ],
      status: "completed",
    });

    expect(rowAction(delivered, now)).toStrictEqual({
      kind: "open",
      label: "Add proof",
      tab: "documents",
    });

    expect(closeOutNeeds(delivered)).toBe(
      "Proof of delivery missing and a charge to review"
    );

    expect(rowAction(row({ status: "completed" }), now)).toBeNull();
  });
});
