/** A stop as the list reads it, in plan order. */
export type DeliveryListStop = {
  id: string;
  type: "pickup" | "dropoff";
  locationName: string | null;
  street: string | null;
  city: string | null;
  country: string | null;
  region: string | null;
  position: number;
  appointmentStart: Date | null;
  appointmentEnd: Date | null;
  timeZone: string;
  arrivedAt: Date | null;
  departedAt: Date | null;
};

/**
 * What a list row shows about a delivery's route: the lane (first and last
 * stop), how many stops are done, the next stop (the first not departed) and
 * the last stop's window end and arrival.
 * `stops` must be one delivery's current stops in plan order.
 */
export function summarizeListStops(stops: DeliveryListStop[]) {
  const first = stops.at(0);
  const last = stops.at(-1);
  const next = stops.find((stop) => !stop.departedAt);

  return {
    origin: first ? { city: first.city, region: first.region } : null,
    destination: last ? { city: last.city, region: last.region } : null,
    stopProgress: {
      completed: stops.filter((stop) => stop.departedAt).length,
      total: stops.length,
    },
    finalStop: last
      ? { appointmentEnd: last.appointmentEnd, arrivedAt: last.arrivedAt }
      : null,
    nextStop: next
      ? {
          id: next.id,
          type: next.type,
          locationName: next.locationName,
          position: next.position,
          appointmentStart: next.appointmentStart,
          appointmentEnd: next.appointmentEnd,
          timeZone: next.timeZone,
          arrivedAt: next.arrivedAt,
          departedAt: next.departedAt,
        }
      : null,
  };
}
