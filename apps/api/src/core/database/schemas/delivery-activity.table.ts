import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { ActivityDetails } from "@/deliveries/activity/activity.schema";

import { users } from "./auth.table";
import { deliveries } from "./delivery.table";

export const deliveryActivityEvents = pgTable(
  "delivery_activity_events",
  {
    id: text().primaryKey(),
    deliveryId: uuid("delivery_id")
      .notNull()
      .references(() => deliveries.id, { onDelete: "cascade" }),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    actorId: uuid("actor_id").references(() => users.id),
    details: jsonb().$type<ActivityDetails>().notNull(),
  },
  (table) => [
    index("delivery_activity_delivery_time_id_idx").on(
      table.deliveryId,
      table.occurredAt,
      table.id
    ),
  ]
);

export type DeliveryActivityEvent = typeof deliveryActivityEvents.$inferSelect;

export type DeliveryActivityEventInsert =
  typeof deliveryActivityEvents.$inferInsert;
