import { sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import {
  deliveries,
  deliveryMessageReads,
  deliveryMessages,
} from "@/core/database/schemas";

/**
 * The outer delivery row has a driver message after `userId`'s read marker,
 * or any driver message when they have none: the same rule as the broker's
 * unread counts, as one correlated condition for the delivery list.
 * Hand-qualified because Drizzle renders bare column names in subqueries.
 */
export function hasUnreadDriverMessages(userId: string): SQL {
  return sql`EXISTS (
    SELECT 1 FROM ${deliveryMessages} m
    LEFT JOIN ${deliveryMessageReads} r
      ON r.delivery_id = m.delivery_id AND r.user_id = ${userId}
    LEFT JOIN ${deliveryMessages} marker ON marker.id = r.last_read_message_id
    WHERE m.delivery_id = ${deliveries.id} AND m.sender_role = 'driver'
      AND (marker.id IS NULL OR (m.created_at, m.id) > (marker.created_at, marker.id))
  )`;
}
