import type { DriverDeliveryDetailResponseDtoOutput } from "@roadvant/api-client";

type DriverDeliveryDetail = DriverDeliveryDetailResponseDtoOutput;

export type DriverDeliveryStop = DriverDeliveryDetail["stops"][number];

/**
 * The single action the driver is asked to confirm next. Stops are worked in
 * plan order: the first stop not yet departed is the current one. The server
 * accepts any order; this only chooses what the screen offers.
 */
export type NextDeliveryStep =
  | { kind: "start" }
  | {
      kind: "arrival" | "departure";
      stop: DriverDeliveryStop;
      stopNumber: number;
    }
  | { kind: "complete" }
  | { kind: "none" };

export function nextDeliveryStep(
  detail: DriverDeliveryDetail
): NextDeliveryStep {
  if (detail.state !== "accepted" || detail.delivery.status !== "active") {
    return { kind: "none" };
  }

  if (!detail.startedAt) {
    return { kind: "start" };
  }

  const index = detail.stops.findIndex((stop) => !stop.departedAt);
  const stop = detail.stops[index];

  if (!stop) {
    return detail.stops.length > 0 ? { kind: "complete" } : { kind: "none" };
  }

  return {
    kind: stop.arrivedAt ? "departure" : "arrival",
    stop,
    stopNumber: index + 1,
  };
}

/** The stop the driver is heading to or standing at, if any remain. */
export function currentStop(detail: DriverDeliveryDetail) {
  const index = detail.stops.findIndex((stop) => !stop.departedAt);
  const stop = detail.stops[index];

  return stop ? { stop, stopNumber: index + 1 } : null;
}
