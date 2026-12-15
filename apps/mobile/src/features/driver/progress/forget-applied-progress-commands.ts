import type { DriverDeliveryDetailResponseDtoOutput } from "@roadvant/api-client";

import { logger } from "@/lib/logger";

import type { DriverProgressAction } from "../tracking/storage/progress-command-store";
import { progressCommandStore } from "../tracking/storage/tracking-database";

type DriverDeliveryDetail = DriverDeliveryDetailResponseDtoOutput;

/** Whether the server state already reflects this progress action. */
export function isProgressApplied(
  detail: DriverDeliveryDetail,
  action: DriverProgressAction,
  stopId: string | null
) {
  if (action === "complete") {
    return detail.delivery.status === "completed";
  }

  if (action === "cancel") {
    return detail.state === "cancelled";
  }

  const stop = detail.stops.find((candidate) => candidate.id === stopId);

  return action === "arrival" ? !!stop?.arrivedAt : !!stop?.departedAt;
}

/**
 * Drops stored command identities whose action the server already shows as
 * applied, e.g. an arrival whose response was lost but which committed.
 * Without this, a later arrival at the same stop (after a broker cleared it)
 * would reuse the old identity and be replayed instead of recorded. Never
 * throws: pruning is housekeeping and a failure only delays it.
 */
export async function forgetAppliedProgressCommands(
  accountId: string,
  detail: DriverDeliveryDetail
) {
  try {
    const commands = await progressCommandStore();
    const stored = commands.listForRequest(accountId, detail.id);

    for (const { action, stopId } of stored) {
      if (isProgressApplied(detail, action, stopId)) {
        commands.forget({ accountId, requestId: detail.id, action, stopId });
      }
    }
  } catch (error) {
    logger.warn("Could not prune applied progress commands", error);
  }
}
