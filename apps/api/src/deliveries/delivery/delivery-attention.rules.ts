import type { SQL } from "drizzle-orm";
import {
  and,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
} from "drizzle-orm";

import {
  deliveries,
  deliveryAccessorials,
  deliveryStops,
  deliveryTrackingSessions,
  organizationZones,
  stopProofFiles,
  stopProofs,
  zoneVisits,
} from "@/core/database/schemas";

import { OPEN_THREAD_STATUSES } from "../messages/delivery-messages.policy";
import { hasUnreadDriverMessages } from "../messages/unread-driver-messages.sql";
import { ATTENTION_THRESHOLDS } from "./delivery-attention.thresholds";
import { projectedEtaAt } from "./delivery-eta.sql";
import type {
  FirstPickup,
  LatestRequest,
  NextStop,
  TrackingSignal,
} from "./delivery-list.joins";

export const ATTENTION_REASON_KINDS = [
  "late",
  "running_late",
  "no_driver",
  "request_expired",
  "request_declined",
  "no_location",
  "missing_proof_of_delivery",
  "detention_to_review",
  "unread_messages",
  "arrival_far_from_stop",
  "visited_out_of_order",
  "inside_restricted_zone",
] as const;

export type AttentionReasonKind = (typeof ATTENTION_REASON_KINDS)[number];

type AttentionJoins = {
  nextStop: NextStop;
  firstPickup: FirstPickup;
  latestRequest: LatestRequest;
  trackingSignal: TrackingSignal;
  /** The signed-in user: unread messages are per reader. */
  viewerId: string;
};

/**
 * Each Needs attention rule as a SQL condition over the list's lateral joins.
 * The attention view filters by any of them and rows report which hold, so
 * the view, its count and each row's reasons can never disagree.
 */
export function attentionConditions({
  nextStop,
  firstPickup,
  latestRequest,
  trackingSignal,
  viewerId,
}: AttentionJoins) {
  const open = isOpen();

  return {
    late: and(
      open,
      isNotNull(nextStop.appointmentEnd),
      lt(nextStop.appointmentEnd, sql`now()`),
      isNull(nextStop.arrivedAt)
    ),
    running_late: runningLateCondition(nextStop, trackingSignal),
    no_driver: and(
      // A load nobody was asked to drive yet (a draft) needs a driver as
      // much as one whose request fell through.
      inArray(deliveries.status, ["draft", "awaiting_driver"]),
      // Declined and expired requests have reasons of their own.
      or(
        isNull(latestRequest.state),
        inArray(latestRequest.state, ["revoked", "cancelled"])
      ),
      isNotNull(firstPickup.appointmentStart),
      lt(
        firstPickup.appointmentStart,
        sql`now() + make_interval(secs => ${ATTENTION_THRESHOLDS.noDriverLeadMs / 1000})`
      )
    ),
    request_expired: requestExpiredCondition(latestRequest),
    request_declined: and(open, eq(latestRequest.state, "declined")),
    no_location: noLocationCondition(trackingSignal),
    missing_proof_of_delivery: and(
      eq(deliveries.status, "completed"),
      gt(
        deliveries.completedAt,
        sql`now() - make_interval(secs => ${ATTENTION_THRESHOLDS.missingProofWindowMs / 1000})`
      ),
      missingProofOfDelivery()
    ),
    // Unlike missing proof, pending charges never age out: each is money the
    // broker has not decided to bill or waive.
    detention_to_review: and(
      eq(deliveries.status, "completed"),
      hasPendingAccessorial()
    ),
    // Per reader, like the unread badges: one broker reading the thread
    // clears it for them only, since each broker answers for themselves.
    unread_messages: and(
      inArray(deliveries.status, OPEN_THREAD_STATUSES),
      hasUnreadDriverMessages(viewerId)
    ),
    // Geofence warnings hold until the broker corrects or dismisses them.
    arrival_far_from_stop: and(
      open,
      hasStopWarning(sql`s.arrival_far_from_stop_at IS NOT NULL`)
    ),
    visited_out_of_order: and(
      open,
      hasStopWarning(
        sql`s.visited_out_of_order_at IS NOT NULL AND s.arrived_at IS NULL`
      )
    ),
    inside_restricted_zone: and(open, insideRestrictedZone()),
  } satisfies Record<AttentionReasonKind, SQL | undefined>;
}

/** Not closed: a load still being planned counts, so its stops can be late. */
function isOpen() {
  return inArray(deliveries.status, ["draft", "awaiting_driver", "active"]);
}

/*
 * The time-based rules on their own, shared by the attention view and the
 * notification detector so a notification and the view never disagree.
 */

/**
 * Projected late while the next stop's window is still open; `late` takes
 * over once it has passed, so the two never both hold for one stop.
 */
export function runningLateCondition(
  nextStop: NextStop,
  trackingSignal: TrackingSignal
) {
  return and(
    isOpen(),
    isNotNull(nextStop.appointmentEnd),
    gte(nextStop.appointmentEnd, sql`now()`),
    isNull(nextStop.arrivedAt),
    gt(
      projectedEtaAt(trackingSignal, nextStop),
      sql`${nextStop.appointmentEnd} + make_interval(secs => ${ATTENTION_THRESHOLDS.runningLateGraceMs / 1000})`
    )
  );
}

/** The latest request is still pending past its expiry. */
export function requestExpiredCondition(latestRequest: LatestRequest) {
  return and(
    isOpen(),
    eq(latestRequest.state, "pending"),
    isNotNull(latestRequest.expiresAt),
    lt(latestRequest.expiresAt, sql`now()`)
  );
}

/** The open tracking session has been silent past the threshold. */
export function noLocationCondition(trackingSignal: TrackingSignal) {
  return and(
    eq(deliveries.status, "active"),
    isNotNull(trackingSignal.lastSignalAt),
    lt(
      trackingSignal.lastSignalAt,
      sql`now() - make_interval(secs => ${ATTENTION_THRESHOLDS.locationQuietMs / 1000})`
    )
  );
}

/** An uploaded BOL photo exists for the stop `stopId` refers to. */
function hasBolPhoto(stopId: SQL) {
  return sql`EXISTS (
    SELECT 1 FROM ${stopProofFiles} f
    WHERE f.stop_id = ${stopId} AND f.kind = 'bol_photo' AND f.status = 'uploaded'
  )`;
}

/**
 * SQL form of `missingProofRequirements` from `@roadvant/shared`, for the
 * required stops only: a current pickup without an uploaded BOL photo, or a
 * final drop-off without an uploaded BOL photo or a receiver name. The note
 * rule needs no check here: the database rejects a non-clean proof without one.
 * Hand-qualified because Drizzle renders bare column names in subqueries.
 */
function missingProofOfDelivery() {
  return sql`(
    EXISTS (
      SELECT 1 FROM ${deliveryStops} s
      WHERE s.delivery_id = ${deliveries.id} AND s.archived_at IS NULL
        AND s.type = 'pickup' AND NOT ${hasBolPhoto(sql`s.id`)}
    )
    OR EXISTS (
      SELECT 1 FROM (
        SELECT last_stop.id, last_stop.type FROM ${deliveryStops} last_stop
        WHERE last_stop.delivery_id = ${deliveries.id} AND last_stop.archived_at IS NULL
        ORDER BY last_stop.position DESC LIMIT 1
      ) final_stop
      LEFT JOIN ${stopProofs} p ON p.stop_id = final_stop.id
      WHERE final_stop.type = 'dropoff' AND (
        NOT ${hasBolPhoto(sql`final_stop.id`)}
        OR coalesce(btrim(p.receiver_name), '') = ''
      )
    )
  )`;
}

/** The delivery has a detention or lumper charge waiting for review. */
function hasPendingAccessorial() {
  return sql`EXISTS (
    SELECT 1 FROM ${deliveryAccessorials} a
    WHERE a.delivery_id = ${deliveries.id} AND a.status = 'pending'
  )`;
}

/** A current stop of the delivery matches `warning` (columns of alias `s`). */
function hasStopWarning(warning: SQL) {
  return sql`EXISTS (
    SELECT 1 FROM ${deliveryStops} s
    WHERE s.delivery_id = ${deliveries.id}
      AND s.archived_at IS NULL
      AND ${warning}
  )`;
}

/**
 * The truck is in one of the company's restricted zones now: a confirmed
 * visit that has not closed, seen by a session that is still tracking (a
 * silence never closes a visit, so an ended session's visit says nothing).
 */
function insideRestrictedZone() {
  return sql`EXISTS (
    SELECT 1 FROM ${zoneVisits} zv
    JOIN ${organizationZones} z
      ON z.organization_id = zv.organization_id AND z.id = zv.zone_id
    JOIN ${deliveryTrackingSessions} ts ON ts.id = zv.session_id
    WHERE zv.delivery_id = ${deliveries.id}
      AND zv.confirmed_at IS NOT NULL
      AND zv.exited_at IS NULL
      AND z.kind = 'restricted'
      AND z.archived_at IS NULL
      AND ts.ended_at IS NULL
  )`;
}

type AttentionConditions = ReturnType<typeof attentionConditions>;

/**
 * The rules about a delivered load's paperwork and charges. They make up the
 * board's To close out view; every other rule is about a load still moving.
 */
export const CLOSE_OUT_REASON_KINDS = [
  "missing_proof_of_delivery",
  "detention_to_review",
] as const satisfies readonly AttentionReasonKind[];

/** A delivered load still has proof to collect or a charge to review. */
export function needsCloseOut(conditions: AttentionConditions) {
  return or(...CLOSE_OUT_REASON_KINDS.map((kind) => conditions[kind]));
}

/** Any rule about an open load holds, snoozed or not. */
function hasOpenReason(conditions: AttentionConditions) {
  return or(
    ...ATTENTION_REASON_KINDS.filter(
      (kind) => !CLOSE_OUT_REASON_KINDS.some((closeOut) => closeOut === kind)
    ).map((kind) => conditions[kind])
  );
}

/** A dispatcher set the load aside and the time has not come yet. */
function isSnoozed() {
  return and(
    isNotNull(deliveries.attentionSnoozedUntil),
    gt(deliveries.attentionSnoozedUntil, sql`now()`)
  );
}

/**
 * The Needs attention view: a rule about an open load holds and nobody set
 * the load aside. Rows keep reporting their reasons while snoozed.
 */
export function needsAttention(conditions: AttentionConditions) {
  return and(
    hasOpenReason(conditions),
    sql`NOT coalesce(${isSnoozed()}, false)`
  );
}

/** Loads that would be in Needs attention but for their snooze. */
export function snoozedAttention(conditions: AttentionConditions) {
  return and(hasOpenReason(conditions), isSnoozed());
}

type UrgencyJoins = Pick<
  AttentionJoins,
  "nextStop" | "firstPickup" | "trackingSignal"
>;

/**
 * The Needs attention queue's order: the group of a load's most urgent
 * reason, then the deadline that group is about, soonest (or longest
 * overdue) first. Loads without a reason, or snoozed, trail by their next
 * stop. The web groups rows by the same ranking (`attention-groups.ts`); keep
 * the two in step.
 */
export function urgencyOrder(
  conditions: AttentionConditions,
  { nextStop, firstPickup, trackingSignal }: UrgencyJoins
) {
  const holds = (kind: AttentionReasonKind) =>
    sql`coalesce(${conditions[kind]}, false)`;

  const rank = sql`CASE
    WHEN coalesce(${isSnoozed()}, false) THEN 6
    WHEN ${holds("late")} THEN 0
    WHEN ${holds("running_late")} THEN 1
    WHEN ${holds("no_driver")} OR ${holds("request_expired")} OR ${holds("request_declined")} THEN 2
    WHEN ${holds("no_location")} THEN 3
    WHEN ${holds("unread_messages")} THEN 4
    WHEN ${holds("arrival_far_from_stop")} OR ${holds("visited_out_of_order")} OR ${holds("inside_restricted_zone")} THEN 5
    ELSE 6
  END`;

  const deadline = sql`CASE ${rank}
    WHEN 0 THEN ${nextStop.appointmentEnd}
    WHEN 1 THEN ${nextStop.appointmentEnd}
    WHEN 2 THEN ${firstPickup.appointmentStart}
    WHEN 3 THEN ${trackingSignal.lastSignalAt}
    ELSE ${nextStop.appointmentStart}
  END`;

  return [sql`${rank} ASC`, sql`${deadline} ASC NULLS LAST`];
}

/** Which rules hold, as booleans selected alongside each row. */
export function attentionFlags(conditions: AttentionConditions) {
  const flag = (kind: AttentionReasonKind) =>
    sql<boolean>`coalesce(${conditions[kind]}, false)`.mapWith(Boolean);

  return {
    late: flag("late"),
    running_late: flag("running_late"),
    no_driver: flag("no_driver"),
    request_expired: flag("request_expired"),
    request_declined: flag("request_declined"),
    no_location: flag("no_location"),
    missing_proof_of_delivery: flag("missing_proof_of_delivery"),
    detention_to_review: flag("detention_to_review"),
    unread_messages: flag("unread_messages"),
    arrival_far_from_stop: flag("arrival_far_from_stop"),
    visited_out_of_order: flag("visited_out_of_order"),
    inside_restricted_zone: flag("inside_restricted_zone"),
  };
}

type AttentionRow = {
  attention: Record<AttentionReasonKind, boolean>;
  nextStopEnd: Date | null;
  etaAt: Date | null;
  firstPickupStart: Date | null;
  lastSignalAt: Date | null;
};

const MINUTE_MS = 60_000;

/** The rules a row matched, with the minutes each one's message needs. */
export function toAttentionReasons(row: AttentionRow, now: number) {
  return ATTENTION_REASON_KINDS.filter((kind) => row.attention[kind]).map(
    (kind) => {
      switch (kind) {
        case "late": {
          return { kind, minutesLate: minutesSince(row.nextStopEnd, now) };
        }

        case "running_late": {
          return {
            kind,
            minutesLate: Math.max(
              0,
              Math.round(
                ((row.etaAt?.getTime() ?? now) -
                  (row.nextStopEnd?.getTime() ?? now)) /
                  MINUTE_MS
              )
            ),
          };
        }

        case "no_driver": {
          return {
            kind,
            minutesUntilPickup: Math.ceil(
              ((row.firstPickupStart?.getTime() ?? now) - now) / MINUTE_MS
            ),
          };
        }

        case "no_location": {
          return {
            kind,
            minutesSinceLocation: minutesSince(row.lastSignalAt, now),
          };
        }

        default: {
          return { kind };
        }
      }
    }
  );
}

function minutesSince(time: Date | null, now: number) {
  return Math.max(0, Math.floor((now - (time?.getTime() ?? now)) / MINUTE_MS));
}
