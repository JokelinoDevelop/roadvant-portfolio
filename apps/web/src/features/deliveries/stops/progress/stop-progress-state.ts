import type { DeliveryStop, StopMilestoneKind } from "../../deliveries.types";
import { isValidStopTimeZone } from "../stop-time";

/**
 * Captures only stop values that affect the timestamp or the stop being edited.
 * Refetches may replace the whole delivery object; unrelated changes must not
 * interrupt editing, while changes to the stop's identity, times, or permission
 * must require review. A removed stop is represented by null.
 */
export function createStopProgressSnapshot(
  stop: DeliveryStop | undefined,
  canRecord: boolean
) {
  if (!stop) {
    return null;
  }

  return {
    id: stop.id,
    position: stop.position,
    type: stop.type,
    locationName: stop.locationName,
    timeZone: stop.timeZone,
    arrivedAt: stop.arrivedAt,
    departedAt: stop.departedAt,
    canRecord,
  };
}

type StopSnapshot = ReturnType<typeof createStopProgressSnapshot>;

/**
 * Compares the reviewed stop values with the latest values by value, not object identity.
 * This keeps equivalent refetches editable and blocks saving against changed
 * stop values until the user acknowledges them, without discarding their input.
 */
export function areStopProgressSnapshotsEqual(
  left: StopSnapshot,
  right: StopSnapshot
): boolean {
  if (left === right) {
    return true;
  }

  return (
    left !== null &&
    right !== null &&
    left.id === right.id &&
    left.position === right.position &&
    left.type === right.type &&
    left.locationName === right.locationName &&
    left.timeZone === right.timeZone &&
    left.arrivedAt === right.arrivedAt &&
    left.departedAt === right.departedAt &&
    left.canRecord === right.canRecord
  );
}

/**
 * Derives editing and clearing permissions from the same current stop data so the
 * controls and submit guards agree. Failed refreshes and unreviewed changes block
 * writes even when cached data remains visible. Arrival cannot be cleared while
 * departure exists, because that would leave an incomplete milestone sequence.
 * These client guards complement the API's authorization and validation.
 */
export function getStopProgressAvailability({
  stop,
  type,
  timeZone,
  canRecord,
  needsFreshDetail,
  stopChanged,
}: {
  stop: DeliveryStop | undefined;
  type: StopMilestoneKind;
  timeZone: string;
  canRecord: boolean;
  needsFreshDetail: boolean;
  stopChanged: boolean;
}) {
  const timeZoneIsValid = isValidStopTimeZone(timeZone);

  const canEdit = Boolean(
    stop && canRecord && !needsFreshDetail && !stopChanged && timeZoneIsValid
  );

  const selectedValue = stop?.[type === "arrival" ? "arrivedAt" : "departedAt"];

  const canClear = Boolean(
    canEdit &&
    selectedValue &&
    !(type === "arrival" && stop?.departedAt !== null)
  );

  return { canEdit, canClear, timeZoneIsValid };
}
