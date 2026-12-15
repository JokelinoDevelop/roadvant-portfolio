import {
  CHECK_IN_ANSWERS,
  CHECK_IN_DELAY_MINUTES,
  CHECK_IN_STATES,
  CHECK_IN_TRIGGERS,
  MAX_CHECK_IN_NOTE_LENGTH,
} from "@roadvant/shared/check-ins";
import { sql } from "drizzle-orm";
import {
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth.table";
import { deliveries, driverRequests } from "./delivery.table";

export const checkInTrigger = pgEnum("check_in_trigger", CHECK_IN_TRIGGERS);

export const checkInState = pgEnum("check_in_state", CHECK_IN_STATES);

export const checkInAnswer = pgEnum("check_in_answer", CHECK_IN_ANSWERS);

/**
 * A "where are you?" asked of the driver of a delivery, and their answer.
 * At most one is open per delivery; it ends answered, expired (no reply in
 * time) or voided (the load closed or the driver was released first). See
 * `deliveries/check-ins`.
 */
export const deliveryCheckIns = pgTable(
  "delivery_check_ins",
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").notNull(),
    deliveryId: uuid("delivery_id").notNull(),
    /** The driver's assignment it was asked on, and that driver. */
    requestId: uuid("request_id").notNull(),
    driverId: uuid("driver_id")
      .notNull()
      .references(() => users.id),
    trigger: checkInTrigger().notNull(),
    state: checkInState().default("open").notNull(),
    /** The dispatcher who asked; null for an automatic check-in. */
    requestedByUserId: uuid("requested_by_user_id").references(() => users.id),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    answer: checkInAnswer(),
    delayMinutes: integer("delay_minutes"),
    note: text(),
    /** Where the phone was when the driver answered, when it could tell. */
    answerLatitude: doublePrecision("answer_latitude"),
    answerLongitude: doublePrecision("answer_longitude"),
    /** When it expired or was voided. */
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: "delivery_check_ins_delivery_organization_fk",
      columns: [table.organizationId, table.deliveryId],
      foreignColumns: [deliveries.organizationId, deliveries.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "delivery_check_ins_assignment_driver_fk",
      columns: [table.requestId, table.deliveryId, table.driverId],
      foreignColumns: [
        driverRequests.id,
        driverRequests.deliveryId,
        driverRequests.matchedUserId,
      ],
    }),
    uniqueIndex("delivery_check_ins_one_open_per_delivery_uidx")
      .on(table.deliveryId)
      .where(sql`${table.state} = 'open'`),
    index("delivery_check_ins_delivery_requested_idx").on(
      table.deliveryId,
      table.requestedAt.desc()
    ),
    index("delivery_check_ins_open_expires_idx")
      .on(table.expiresAt)
      .where(sql`${table.state} = 'open'`),
    check(
      "delivery_check_ins_expiry_after_request_check",
      sql`${table.expiresAt} > ${table.requestedAt}`
    ),
    check(
      "delivery_check_ins_manual_requester_check",
      sql`(${table.trigger} = 'manual') = (${table.requestedByUserId} IS NOT NULL)`
    ),
    check(
      "delivery_check_ins_answered_check",
      sql`(${table.state} = 'answered') = (${table.answeredAt} IS NOT NULL AND ${table.answer} IS NOT NULL)`
    ),
    check(
      "delivery_check_ins_closed_check",
      sql`(${table.state} IN ('expired', 'voided')) = (${table.closedAt} IS NOT NULL)`
    ),
    check(
      "delivery_check_ins_delay_check",
      sql`${table.delayMinutes} IS NULL OR ${table.delayMinutes} IN (${sql.raw(CHECK_IN_DELAY_MINUTES.join(", "))})`
    ),
    check(
      "delivery_check_ins_note_length_check",
      sql`${table.note} IS NULL OR char_length(${table.note}) BETWEEN 1 AND ${sql.raw(String(MAX_CHECK_IN_NOTE_LENGTH))}`
    ),
    check(
      "delivery_check_ins_answer_position_check",
      sql`(${table.answerLatitude} IS NULL) = (${table.answerLongitude} IS NULL)`
    ),
  ]
);

export type DeliveryCheckIn = typeof deliveryCheckIns.$inferSelect;

export type DeliveryCheckInInsert = typeof deliveryCheckIns.$inferInsert;
