import {
  DeliveryStop,
  StopMilestoneHistoryInsert,
} from "@/core/database/schemas";

export function buildMilestoneRows(
  stops: DeliveryStop[],
  actorId: string
): StopMilestoneHistoryInsert[] {
  const rows: StopMilestoneHistoryInsert[] = [];

  for (const stop of stops) {
    if (stop.arrivedAt) {
      rows.push({
        actorId,
        stopId: stop.id,
        milestone: "arrival",
        occurredAt: stop.arrivedAt,
        newValue: stop.arrivedAt,
        oldValue: null,
        source: "broker",
      });
    }

    if (stop.departedAt) {
      rows.push({
        actorId,
        stopId: stop.id,
        milestone: "departure",
        occurredAt: stop.departedAt,
        newValue: stop.departedAt,
        oldValue: null,
        source: "broker",
      });
    }
  }

  return rows;
}
