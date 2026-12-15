import { randomUUID } from "node:crypto";

import type { z } from "zod";

import type {
  DeliveryAccessorial,
  DeliveryActivityEventInsert,
} from "@/core/database/schemas";

import { stopLabelFor } from "../activity/activity-event";
import type { accessorialActivitySchema } from "../activity/activity.schema";

export type AccessorialActivityAction = z.infer<
  typeof accessorialActivitySchema
>["action"];

type ActivityStop = { locationName: string | null; position: number };

type AccessorialChange = {
  action: AccessorialActivityAction;
  actorId: string | null;
  /** The note given with this change; null when it carried none. */
  note: string | null;
  occurredAt: Date;
};

/** The activity event for a change to `accessorial`, showing its values after the change. */
export function accessorialActivity(
  accessorial: DeliveryAccessorial,
  stop: ActivityStop,
  { action, actorId, note, occurredAt }: AccessorialChange
): DeliveryActivityEventInsert {
  return {
    id: `accessorial:${accessorial.id}:${randomUUID()}`,
    deliveryId: accessorial.deliveryId,
    occurredAt,
    actorId,
    details: {
      kind: "accessorial",
      accessorialId: accessorial.id,
      accessorialKind: accessorial.kind,
      party: accessorial.party,
      action,
      stopId: accessorial.stopId,
      stopLabel: stopLabelFor(stop),
      minutes: accessorial.minutes,
      amountCents: accessorial.amountCents,
      currency: accessorial.currency,
      note,
    },
  };
}
